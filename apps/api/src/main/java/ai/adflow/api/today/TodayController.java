package ai.adflow.api.today;

import ai.adflow.api.brand.BrandConnection;
import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.client.Billing;
import ai.adflow.api.learning.Learning;
import ai.adflow.api.learning.LearningRepository;
import ai.adflow.api.learning.Learnings;
import ai.adflow.api.plan.MonthlyPlan;
import ai.adflow.api.plan.MonthlyPlanRepository;
import ai.adflow.api.security.Role;
import ai.adflow.api.store.brand.BrandProfile;
import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.timelog.TimeEntry;
import ai.adflow.api.timelog.TimeEntryRepository;
import ai.adflow.api.tournament.SpendGuard;
import ai.adflow.api.tournament.TourRound;
import ai.adflow.api.tournament.Tournament;
import ai.adflow.api.tournament.TournamentRepository;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.MemberRepository;
import ai.adflow.api.workspace.Workspaces;
import jakarta.transaction.Transactional;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 오늘의 결정 중 사람이 해야 하는 일 (기능 5, 정책서 15.1의 1·2순위). 성과 숫자에서 나오는 3순위 이하는 웹이
 * 기존 규칙(action-queue)으로 만든다. brandProfileId 를 주면 그 브랜드만, 안 주면 워크스페이스 전체다.
 */
@RestController
@RequestMapping("/today")
public class TodayController {

  /** 오늘의 결정 카드 한 장. amount 는 같은 순위 안에서 큰 것부터 보여 주는 기준이다(정책서 15.1). */
  public record Decision(
      String key, int priority, String brandProfileId, String brandName, String title, String body, String link,
      String action, double amount) {}

  public record DismissRequest(String key) {}

  /** 대시보드 담당 브랜드 표 한 줄 (기능 5-1). budgetCap 은 이번 달 승인된 계획의 총예산 상한, 없으면 null. */
  public record BrandRow(
      String brandProfileId, String brandName, double monthSpend, Long budgetCap, int runningExperiments,
      int pendingApprovals, int draftLearnings, int weekMinutes) {}

  private static final ZoneId KST = ZoneId.of("Asia/Seoul");
  private static final Duration SNOOZE = Duration.ofDays(7);

  private final Workspaces workspaces;
  private final TournamentRepository tournaments;
  private final LearningRepository learnings;
  private final MonthlyPlanRepository plans;
  private final MemberRepository members;
  private final BrandProfileRepository profiles;
  private final Billing billing;
  private final DismissalRepository dismissals;
  private final BrandConnectionRepository connections;
  private final SpendGuard spendGuard;
  private final TimeEntryRepository timeEntries;
  private final Clock clock;

  public TodayController(
      Workspaces workspaces,
      TournamentRepository tournaments,
      LearningRepository learnings,
      MonthlyPlanRepository plans,
      MemberRepository members,
      BrandProfileRepository profiles,
      Billing billing,
      DismissalRepository dismissals,
      BrandConnectionRepository connections,
      SpendGuard spendGuard,
      TimeEntryRepository timeEntries,
      Clock clock) {
    this.workspaces = workspaces;
    this.tournaments = tournaments;
    this.learnings = learnings;
    this.plans = plans;
    this.members = members;
    this.profiles = profiles;
    this.billing = billing;
    this.dismissals = dismissals;
    this.connections = connections;
    this.spendGuard = spendGuard;
    this.timeEntries = timeEntries;
    this.clock = clock;
  }

  @GetMapping
  public Map<String, List<Decision>> today(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(value = "brandProfileId", required = false) String brandId,
      @RequestParam(value = "scope", required = false) String scope) {
    Member me = workspaces.current(jwt.getSubject());
    String ws = me.getWorkspaceId();
    // 브랜드 하나, 내 담당 브랜드 전체(scope=mine), 워크스페이스 전체 중 하나로 거른다 (기능명세 1.2).
    Set<String> only = brandId != null ? Set.of(brandId) : "mine".equals(scope) ? managedBy(ws, me.getEmail()) : null;
    java.util.function.Predicate<String> inScope = b -> only == null || only.contains(b);
    Map<String, String> names =
        profiles.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .collect(Collectors.toMap(BrandProfile::getId, p -> p.getName() == null ? "브랜드" : p.getName(), (a, b) -> a));
    Function<String, String> name = id -> names.getOrDefault(id, "브랜드");
    List<Decision> out = new ArrayList<>();

    for (Tournament t : tournaments.findByOwnerKeyOrderByCreatedAtDesc(ws)) {
      if (!inScope.test(t.getBrandProfileId())) continue;
      if ("completed".equals(t.getStatus())) continue;
      String b = t.getBrandProfileId();
      String link = "/ab-tests/" + t.getId();
      double budget = t.getDailyBudget() == null ? 0 : t.getDailyBudget();
      String status = t.getLaunchRequest() == null ? null : t.getLaunchRequest().getStatus();
      if (t.getLastError() != null) {
        // 1순위 — 광고가 멈췄거나 돈이 새는 일.
        out.add(new Decision("stopped:" + t.getId(), 1, b, name.apply(b),
            "'" + t.getProductName() + "' 실험이 멈췄어요", t.getLastError(), link, "확인하기", budget));
        continue;
      }
      if ("pending".equals(status)) {
        out.add(new Decision("launch-pending:" + t.getId() + ":" + t.getLaunchRequest().getRequestedAt(), 2, b, name.apply(b),
            "'" + t.getProductName() + "' 다음 실험이 승인을 기다려요",
            t.getLaunchRequest().getRequestedBy() + "님이 게재를 요청했어요.", link, "승인하러 가기", budget));
      }
      TourRound last = t.getRounds().isEmpty() ? null : t.getRounds().get(t.getRounds().size() - 1);
      if (last != null && "unjudgeable".equals(last.getStatus())) {
        int short_ = last.getImpressionShortfall() == null ? 0 : last.getImpressionShortfall();
        out.add(new Decision("unjudgeable:" + t.getId() + ":" + last.getIndex(), 2, b, name.apply(b),
            "'" + t.getProductName() + "' 실험을 판정하지 못했어요",
            "노출이 " + String.format("%,d", short_) + "회 모자라요. 기간이나 하루 예산을 늘릴지 정해 주세요.", link, "실험 보기", budget));
      }
    }

    Map<String, Long> drafts =
        learnings.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .filter(l -> Learnings.DRAFT.equals(l.getStatus()))
            .filter(l -> inScope.test(l.getBrandProfileId()))
            .collect(Collectors.groupingBy(Learning::getBrandProfileId, Collectors.counting()));
    drafts.forEach((b, n) -> out.add(new Decision("drafts:" + b + ":" + n, 2, b, name.apply(b),
        "확정하지 않은 배운 것이 " + n + "개 있어요", "확정한 것만 다음 실험을 만들 때 써요.", "/learnings", "확인하러 가기", 0)));

    // 대행 브랜드(고객이 있는 브랜드)에 이번 달 승인된 계획이 없으면 새 실험을 올릴 수 없다 (정책서 11.4).
    LocalDate today = LocalDate.now(clock.withZone(KST));
    String month = YearMonth.from(today).toString();
    // 월 초에는 직원이 아직 계획을 만들 시간이 있다. 첫 영업일이 지나야 오늘의 결정으로 올린다 (기능명세 12-1).
    if (TodayRules.planOverdue(today)) members.findByWorkspaceIdAndRemovedAtIsNullOrderByJoinedAtAsc(ws).stream()
        .filter(m -> m.getRole() == Role.CLIENT && m.getBrandProfileId() != null)
        .map(Member::getBrandProfileId)
        .distinct()
        .filter(inScope)
        .filter(b -> plans.findById(MonthlyPlanRepository.idOf(b, month))
            .filter(p -> MonthlyPlan.APPROVED.equals(p.getStatus())).isEmpty())
        .forEach(b -> out.add(new Decision("no-plan:" + b + ":" + month, 2, b, name.apply(b),
            "이번 달 광고 계획이 승인되지 않았어요", "승인된 계획이 없으면 새 실험을 게재할 수 없어요.",
            "/plans/" + b + "/" + month, "계획 보러 가기", 0)));

    // 입금 지연은 팀장에게만 (기능명세 5-1).
    if (me.getRole() == Role.LEAD) {
      for (String b : names.keySet()) {
        if (!inScope.test(b)) continue;
        long days = billing.overdueDays(ws, b);
        if (days > 0) {
          out.add(new Decision("overdue:" + b, 2, b, name.apply(b),
              "입금이 " + days + "일 늦어지고 있어요", "30일을 넘기면 새 실험을 게재할 수 없어요.", "/clients", "고객사 보러 가기", days));
        }
      }
    }

    // 4순위 — 확정된 배운 것에서 다음 실험 제안 (정책서 15.1). 브랜드마다 가장 최근 것 하나. 누르면 가설·요소가 채워진 실험 만들기가 열린다.
    Map<String, Learning> latestWin = new java.util.LinkedHashMap<>();
    learnings.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
        .filter(l -> Learnings.CONFIRMED.equals(l.getStatus()))
        .filter(l -> inScope.test(l.getBrandProfileId()))
        .filter(l -> TodayRules.hypothesis(l) != null)
        .forEach(l -> latestWin.putIfAbsent(l.getBrandProfileId(), l));
    latestWin.forEach((b, l) -> out.add(new Decision("next:" + b + ":" + l.getId(), 4, b, name.apply(b),
        "다음 실험을 해 볼까요?", TodayRules.hypothesis(l),
        TodayRules.newExperimentLink(TodayRules.hypothesis(l), TodayRules.nextElement(l.getAxis())),
        "실험 만들기", l.getSpend() == null ? 0 : l.getSpend())));

    var now = clock.instant();
    List<Decision> visible =
        out.stream()
            .filter(d -> d.priority() == 1
                || dismissals.findById(me.getEmail() + "|" + d.key()).map(x -> x.getUntil().isBefore(now)).orElse(true))
            .sorted(Comparator.comparingInt(Decision::priority).thenComparing(Comparator.comparingDouble(Decision::amount).reversed()))
            .toList();
    return Map.of("items", visible);
  }

  /** 담당 브랜드 표 — scope=mine 이면 내 담당만, 아니면 워크스페이스 전체 (기능 5-1). */
  @GetMapping("/brands")
  public Map<String, List<BrandRow>> brands(
      @AuthenticationPrincipal Jwt jwt, @RequestParam(value = "scope", required = false) String scope) {
    Member me = workspaces.current(jwt.getSubject());
    String ws = me.getWorkspaceId();
    Set<String> only = "mine".equals(scope) ? managedBy(ws, me.getEmail()) : null;
    LocalDate today = LocalDate.now(clock.withZone(KST));
    String month = YearMonth.from(today).toString();
    LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    List<Tournament> all = tournaments.findByOwnerKeyOrderByCreatedAtDesc(ws);
    List<Learning> allLearnings = learnings.findByOwnerKeyOrderByUpdatedAtDesc(ws);
    List<TimeEntry> week =
        timeEntries.findByWorkspaceIdAndWorkDateBetweenOrderByWorkDateDesc(ws, monday.toString(), monday.plusDays(6).toString());
    List<BrandRow> rows =
        profiles.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .filter(p -> only == null || only.contains(p.getId()))
            .map(p -> {
              String b = p.getId();
              List<Tournament> mine = all.stream().filter(t -> b.equals(t.getBrandProfileId())).toList();
              Long cap =
                  plans.findById(MonthlyPlanRepository.idOf(b, month))
                      .filter(x -> ws.equals(x.getOwnerKey()) && MonthlyPlan.APPROVED.equals(x.getStatus()))
                      .map(MonthlyPlan::getBudgetCap)
                      .orElse(null);
              return new BrandRow(
                  b,
                  p.getName() == null ? "브랜드" : p.getName(),
                  spendGuard.monthSpend(ws, b),
                  cap,
                  (int) mine.stream().filter(t -> "running".equals(t.getStatus())).count(),
                  (int) mine.stream()
                      .filter(t -> t.getLaunchRequest() != null && "pending".equals(t.getLaunchRequest().getStatus()))
                      .count(),
                  (int) allLearnings.stream()
                      .filter(l -> b.equals(l.getBrandProfileId()) && Learnings.DRAFT.equals(l.getStatus()))
                      .count(),
                  week.stream().filter(e -> b.equals(e.getBrandProfileId())).mapToInt(TimeEntry::getMinutes).sum());
            })
            .toList();
    return Map.of("items", rows);
  }

  private Set<String> managedBy(String ws, String email) {
    return connections.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
        .filter(c -> email.equalsIgnoreCase(c.getManagerEmail()))
        .map(BrandConnection::getId)
        .collect(Collectors.toSet());
  }

  /** "나중에" — 같은 근거로 7일 동안 다시 보여 주지 않는다. 1순위는 미룰 수 없다 (정책서 15.1). */
  @PostMapping("/dismiss")
  @Transactional
  public Map<String, Boolean> dismiss(@AuthenticationPrincipal Jwt jwt, @RequestBody DismissRequest body) {
    Member me = workspaces.current(jwt.getSubject());
    if (body.key() == null || body.key().isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "미룰 카드를 찾지 못했어요.");
    }
    if (body.key().startsWith("stopped:")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "멈춘 실험은 미룰 수 없어요. 원인을 확인해 주세요.");
    }
    dismissals.save(new Dismissal(me.getEmail() + "|" + body.key(), clock.instant().plus(SNOOZE)));
    return Map.of("ok", true);
  }
}
