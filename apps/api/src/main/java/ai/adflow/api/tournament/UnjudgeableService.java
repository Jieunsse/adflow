package ai.adflow.api.tournament;

import ai.adflow.api.brand.BrandConnection;
import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.learning.LearningRepository;
import ai.adflow.api.learning.Learnings;
import ai.adflow.api.meta.MetaGraphClient;
import ai.adflow.api.security.Role;
import ai.adflow.api.workspace.Member;
import jakarta.transaction.Transactional;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * 판정 불가가 된 실험의 제안 두 가지 (기능 3, 정책서 13.3): 기간 3일 늘리기, 하루 예산 늘리기.
 *
 * <p>둘 중 하나를 한 번만 할 수 있다 (정책서 9.6: 기간 연장은 한 번). 승인하는 사람(팀장, 담당 팀원·게재)이
 * 직접 누르는 것이 곧 승인이다 — 늘린 광고비는 이번 달 상한 검사를 다시 거친다.
 *
 * <p>shortcut: 하루 예산 제안은 지난 7일 대신 이 실험이 모은 성과로 노출당 비용을 어림한다. Meta 가 진행 중인 A/B
 * 테스트의 광고 세트 수정을 거절하면 그 안내를 그대로 보여 준다 — 실제 계정에서 확인해야 한다.
 */
@Service
public class UnjudgeableService {

  public static final int EXTEND_DAYS = 3;

  private static final ZoneId KST = ZoneId.of("Asia/Seoul");

  /** available 이 false 면 화면은 제안 버튼을 보이지 않는다. */
  public record Suggestion(boolean available, int extendDays, long suggestedDailyBudget, int shortfall) {}

  private final TournamentRepository repository;
  private final BrandConnectionRepository brands;
  private final MetaGraphClient graph;
  private final SpendGuard spendGuard;
  private final Clock clock;
  private final LearningRepository learnings;

  public UnjudgeableService(
      TournamentRepository repository,
      BrandConnectionRepository brands,
      MetaGraphClient graph,
      SpendGuard spendGuard,
      Clock clock,
      LearningRepository learnings) {
    this.learnings = learnings;
    this.repository = repository;
    this.brands = brands;
    this.graph = graph;
    this.spendGuard = spendGuard;
    this.clock = clock;
  }

  public Suggestion suggest(Member me, String id) {
    Tournament t = load(me, id);
    TourRound r = unjudgeableRound(t);
    if (r == null || Boolean.TRUE.equals(t.getPeriodExtended())) {
      return new Suggestion(false, EXTEND_DAYS, 0, 0);
    }
    int shortfall = r.getImpressionShortfall() == null ? 0 : r.getImpressionShortfall();
    return new Suggestion(true, EXTEND_DAYS, suggestedDailyBudget(t, r, shortfall), shortfall);
  }

  /**
   * 모자란 노출(소재 둘 다)을 늘어난 기간 안에 채울 하루 예산. 이 실험의 1,000회 노출당 비용으로 어림하고 1,000원
   * 단위로 올린다. 성과가 없으면 지금의 1.5배.
   */
  static long suggestedDailyBudget(double dailyBudget, int shortfall, double spend, long impressions) {
    double extraPerDay;
    if (impressions > 0 && spend > 0) {
      extraPerDay = shortfall * 2.0 * (spend / impressions) / EXTEND_DAYS;
    } else {
      extraPerDay = dailyBudget * 0.5;
    }
    return (long) (Math.ceil((dailyBudget + extraPerDay) / 1000.0) * 1000);
  }

  private static long suggestedDailyBudget(Tournament t, TourRound r, int shortfall) {
    double spend = 0;
    long impressions = 0;
    if (r.getAdKpis() != null) {
      for (TourRound.Kpi k : r.getAdKpis()) {
        spend += k.getSpend() == null ? 0 : k.getSpend();
        impressions += k.getImpressions() == null ? 0 : k.getImpressions();
      }
    }
    return suggestedDailyBudget(t.getDailyBudget() == null ? 0 : t.getDailyBudget(), shortfall, spend, impressions);
  }

  /** 기간만 3일 늘린다. */
  @Transactional
  public Tournament extendPeriod(Member me, String id) {
    return apply(me, id, null);
  }

  /** 하루 예산을 제안한 금액으로 올리고 기간도 3일 늘린다. 기간이 끝난 실험이라 늘리지 않으면 바로 또 끝난다. */
  @Transactional
  public Tournament raiseBudget(Member me, String id) {
    return apply(me, id, Boolean.TRUE);
  }

  private Tournament apply(Member me, String id, Boolean raise) {
    Tournament t = load(me, id);
    requireApprover(me, t);
    TourRound r = unjudgeableRound(t);
    if (r == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "판정하지 못한 실험이 아니에요. 화면을 새로 고쳐 주세요.");
    if (Boolean.TRUE.equals(t.getPeriodExtended())) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "기간과 예산은 한 번만 늘릴 수 있어요. 이 실험은 이미 늘렸어요.");
    }
    if (spendGuard.capReached(t.getOwnerKey(), t.getBrandProfileId())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "이번 달 예산 상한을 넘어요. 고객에게 상한을 늘려 달라고 요청해 주세요.");
    }

    TournamentDelivery d = t.getDelivery();
    int days = (d == null || d.getRoundDays() == null ? 4 : d.getRoundDays()) + EXTEND_DAYS;
    double daily = t.getDailyBudget() == null ? 0 : t.getDailyBudget();
    if (raise != null) {
      daily = suggestedDailyBudget(t, r, r.getImpressionShortfall() == null ? 0 : r.getImpressionShortfall());
    }

    updateMeta(t, r, days, raise != null ? daily : null);

    if (d != null) d.setRoundDays(days);
    t.setDailyBudget(daily);
    if (t.getExperimentDays() != null) t.setExperimentDays(days);
    t.setPeriodExtended(true);
    r.setStatus("running");
    // 판정 불가로 남은 배운 것 초안은 지운다 — 다시 판정이 나면 그 결과로 새로 만든다 (같은 라운드는 한 번만 만든다).
    learnings
        .findById(t.getId() + "_r" + r.getIndex())
        .filter(l -> Learnings.UNJUDGEABLE.equals(l.getResult()) && Learnings.DRAFT.equals(l.getStatus()))
        .ifPresent(learnings::delete);
    t.setExperimentState(ExperimentStates.RUNNING);
    return repository.save(t);
  }

  /** Meta 의 광고 세트 종료일(과 하루 예산)을 바꾼다. 하나라도 실패하면 예외 — 저장은 일어나지 않는다. */
  private void updateMeta(Tournament t, TourRound r, int roundDays, Double newDaily) {
    TournamentDelivery d = t.getDelivery();
    if (d == null || r.getAdSetIds() == null || r.getLaunchedAt() == null) return;
    long end =
        Instant.parse(r.getLaunchedAt()).atZone(KST).toLocalDate().plusDays(roundDays).atTime(23, 59, 59)
            .atZone(KST).toEpochSecond();
    for (String adSetId : r.getAdSetIds()) {
      Map<String, Object> body = new java.util.LinkedHashMap<>();
      body.put("end_time", end);
      if (newDaily != null) body.put("daily_budget", String.valueOf(Math.round(newDaily / 2)));
      try {
        graph.post("/" + adSetId, body, d.getAccessToken());
      } catch (RuntimeException e) {
        throw new ResponseStatusException(
            HttpStatus.BAD_GATEWAY, "Meta에서 광고를 바꾸지 못했어요. 잠시 뒤 다시 하거나 광고 관리자에서 직접 바꿔 주세요.");
      }
    }
  }

  private static TourRound unjudgeableRound(Tournament t) {
    List<TourRound> rounds = t.getRounds();
    if (rounds.isEmpty()) return null;
    TourRound last = rounds.get(rounds.size() - 1);
    return "unjudgeable".equals(last.getStatus()) ? last : null;
  }

  /** 팀장, 그리고 그 브랜드의 담당 직원 중 팀원·게재 (정책서 5.1·5.2). */
  private void requireApprover(Member me, Tournament t) {
    if (me.getRole() == Role.LEAD) return;
    String manager = brands.findById(t.getBrandProfileId()).map(BrandConnection::getManagerEmail).orElse(null);
    if (me.getRole() == Role.MEMBER_PUBLISH && me.getEmail().equals(manager)) return;
    throw new ResponseStatusException(
        HttpStatus.FORBIDDEN, "이 브랜드의 담당 직원과 팀장만 늘릴 수 있어요. 팀장에게 요청해 주세요.");
  }

  private Tournament load(Member me, String id) {
    return repository
        .findById(id)
        .filter(t -> me.getWorkspaceId().equals(t.getOwnerKey()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "실험을 찾지 못했어요."));
  }
}
