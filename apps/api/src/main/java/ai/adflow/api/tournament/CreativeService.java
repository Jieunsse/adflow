package ai.adflow.api.tournament;

import ai.adflow.api.brand.BrandConnection;
import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.notification.Notifications;
import ai.adflow.api.security.Role;
import ai.adflow.api.store.sop.BrandRuleChecker;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.MemberRepository;
import jakarta.transaction.Transactional;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * 소재 만들기와 검수 (기능 2, 정책서 9.6·10.1·10.2). 바꾸는 요소만 저장하고 나머지는 기준 소재와 같게 맞춘다.
 *
 * <p>상태 바꾸기는 {@link ExperimentStates#require} 로 검사한다. 검수 단계는 새 화면이 만든 실험(실험 상태가 있는
 * 실험)에만 있다.
 */
@Service
public class CreativeService {

  private static final Logger log = LoggerFactory.getLogger(CreativeService.class);

  /** 소재를 고칠 수 있는 상태. 예전 실험(상태 없음)도 포함한다. */
  private static final Set<String> EDITABLE =
      Set.of(
          ExperimentStates.CREATIVE_PREP,
          ExperimentStates.IN_REVIEW,
          ExperimentStates.AWAITING_APPROVAL,
          ExperimentStates.REJECTED);

  public record Check(long blocks, long warns, List<BrandRuleChecker.Violation> violations) {}

  /**
   * canEdit 가 false 면 editBlocked 에 이유가 있다. canReview: 지금 이 사람이 "검수 완료"를 누를 수 있는지.
   */
  public record View(
      Tournament tournament,
      Check check,
      boolean selfReviewAllowed,
      boolean canReview,
      boolean canEdit,
      String editBlocked) {}

  public record Save(String headline, String primaryText, String imageUrl, String origin) {}

  public record Candidates(List<String> headlines, List<String> primaryTexts, String ai) {}

  private final TournamentRepository repository;
  private final CreativeRules rules;
  private final ReviewSettingsRepository settings;
  private final BrandConnectionRepository brands;
  private final ChallengerCopyClient copy;
  private final Notifications notifications;
  private final MemberRepository members;
  private final Clock clock;

  public CreativeService(
      TournamentRepository repository,
      CreativeRules rules,
      ReviewSettingsRepository settings,
      BrandConnectionRepository brands,
      ChallengerCopyClient copy,
      Notifications notifications,
      MemberRepository members,
      Clock clock) {
    this.repository = repository;
    this.rules = rules;
    this.settings = settings;
    this.brands = brands;
    this.copy = copy;
    this.notifications = notifications;
    this.members = members;
    this.clock = clock;
  }

  public boolean selfReviewAllowed(String workspaceId) {
    return settings.findById(workspaceId).map(ReviewSettings::isSelfReviewAllowed).orElse(true);
  }

  public boolean setSelfReviewAllowed(Member me, boolean allowed) {
    if (me.getRole() != Role.LEAD) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "팀장만 바꿀 수 있어요.");
    ReviewSettings s = settings.findById(me.getWorkspaceId()).orElseGet(() -> new ReviewSettings(me.getWorkspaceId(), allowed));
    s.setSelfReviewAllowed(allowed);
    settings.save(s);
    return allowed;
  }

  public View view(Member me, String id) {
    Tournament t = load(me, id);
    BrandRuleChecker.Result r = rules.check(t);
    String blocked = editBlocked(t);
    return new View(
        t,
        new Check(r.blocks(), r.warns(), r.violations()),
        selfReviewAllowed(me.getWorkspaceId()),
        canReview(me, t),
        blocked == null,
        blocked);
  }

  /** 바꾸는 요소만 저장한다. 나머지는 기준 소재와 같게 맞춘다. */
  @Transactional
  public Tournament save(Member me, String id, Save req) {
    Tournament t = load(me, id);
    String blocked = editBlocked(t);
    if (blocked != null) throw conflict(blocked);

    String el = t.getChangeElement();
    if ("cta".equals(el)) {
      throw conflict("행동 유도 버튼을 바꾸는 실험은 아직 소재 화면에서 만들 수 없어요. 다른 요소로 새 실험을 만들어 주세요.");
    }
    Tournament.Variant base = t.getChampion();
    Tournament.Variant out = new Tournament.Variant();
    boolean all = el == null; // 예전 실험은 요소를 몰라 전부 고칠 수 있다
    out.setHeadline(all || "headline".equals(el) ? text(req.headline()) : base.getHeadline());
    out.setPrimaryText(all || "primary_text".equals(el) ? text(req.primaryText()) : base.getPrimaryText());
    out.setImageUrl(all || "image".equals(el) ? blankToNull(req.imageUrl()) : base.getImageUrl());

    if (all || "headline".equals(el)) limit("헤드라인", out.getHeadline(), BrandRuleChecker.HEADLINE_MAX);
    if (all || "primary_text".equals(el)) limit("본문", out.getPrimaryText(), BrandRuleChecker.PRIMARY_MAX);
    if ("image".equals(el) && out.getImageUrl() == null) throw bad("이미지를 먼저 만들거나 골라 주세요.");

    t.setPendingChallenger(out); // 요청·승인도 함께 무효가 된다
    t.clearReview();
    if ("ai".equals(req.origin())) {
      t.setCreativeAi("Gemini");
      t.setCreativeHumanEdited(false);
    } else {
      t.setCreativeHumanEdited(true);
    }
    String shown = t.getExperimentState();
    if (ExperimentStates.AWAITING_APPROVAL.equals(shown) || ExperimentStates.REJECTED.equals(shown)) {
      ExperimentStates.require(shown, ExperimentStates.CREATIVE_PREP);
      t.setExperimentState(ExperimentStates.CREATIVE_PREP);
    }
    return repository.save(t);
  }

  @Transactional
  public Tournament requestReview(Member me, String id) {
    Tournament t = load(me, id);
    requireReviewable(t);
    String from = t.getExperimentState();
    ExperimentStates.require(from, ExperimentStates.IN_REVIEW);
    Tournament.Variant v = t.getPendingChallenger();
    if (v == null || v.getHeadline() == null || v.getPrimaryText() == null) throw bad("소재가 아직 다 만들어지지 않았어요.");
    if (!LaunchChecks.onlyElementDiffers(t)) throw bad("두 소재가 바꾸는 요소 말고도 달라요. 다른 부분을 맞춰 주세요.");
    rules.check(t).violations().stream()
        .filter(x -> BrandRuleChecker.BLOCK.equals(x.severity()))
        .findFirst()
        .ifPresent(x -> { throw bad(x.message()); });

    t.setExperimentState(ExperimentStates.IN_REVIEW);
    t.setCreativeRequestedBy(me.getEmail());
    t.setCreativeReviewedBy(null);
    t.setCreativeReviewedAt(null);
    Tournament saved = repository.save(t);

    List<String> to = new ArrayList<>(notifications.leads(me.getWorkspaceId()));
    members.findByWorkspaceIdAndRemovedAtIsNullOrderByJoinedAtAsc(me.getWorkspaceId()).stream()
        .filter(m -> m.getRole() == Role.MEMBER_REVIEW)
        .forEach(m -> to.add(m.getEmail()));
    if (selfReviewAllowed(me.getWorkspaceId())) to.add(me.getEmail());
    notifySafely(to, me.getWorkspaceId(), "review-request", "'" + Notifications.name(saved.getProductName()) + "' 소재가 검수를 기다려요.", saved, "review-request:" + id + ":" + clock.instant());
    return saved;
  }

  @Transactional
  public Tournament completeReview(Member me, String id) {
    Tournament t = load(me, id);
    requireInReview(t);
    if (!canReview(me, t)) {
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN,
          "검수는 콘텐츠 마케터와 팀장이 해요. 본인이 만든 소재는 팀장이 설정에서 본인 검수를 켜야 검수할 수 있어요.");
    }
    rules.check(t).violations().stream()
        .filter(x -> BrandRuleChecker.BLOCK.equals(x.severity()))
        .findFirst()
        .ifPresent(x -> { throw bad(x.message()); });

    t.setExperimentState(ExperimentStates.CREATIVE_PREP);
    t.setCreativeReviewedBy(me.getEmail());
    t.setCreativeReviewedAt(clock.instant().toString());
    Tournament saved = repository.save(t);

    List<String> to = new ArrayList<>();
    if (saved.getCreativeRequestedBy() != null) to.add(saved.getCreativeRequestedBy());
    brands.findById(saved.getBrandProfileId()).map(BrandConnection::getManagerEmail).ifPresent(to::add);
    notifySafely(to, me.getWorkspaceId(), "review-done", "'" + Notifications.name(saved.getProductName()) + "' 소재 검수가 끝났어요. 게재를 요청해 주세요.", saved, "review-done:" + id + ":" + saved.getCreativeReviewedAt());
    return saved;
  }

  /** 검수 요청을 거둔다. 요청한 사람이나 검수할 수 있는 사람이 한다. */
  @Transactional
  public Tournament withdrawReview(Member me, String id) {
    Tournament t = load(me, id);
    requireInReview(t);
    if (!me.getEmail().equals(t.getCreativeRequestedBy()) && !canReview(me, t)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "검수 요청을 한 사람이나 검수하는 사람만 거둘 수 있어요.");
    }
    t.setExperimentState(ExperimentStates.CREATIVE_PREP);
    t.setCreativeRequestedBy(null);
    return repository.save(t);
  }

  /** AI 후보 3개 또는 다듬은 문구. 브랜드 규칙을 어긴 후보는 뺀다. */
  public Candidates candidates(Member me, String id, String field, String instruction, String current) {
    Tournament t = load(me, id);
    String hint = null;
    if (instruction != null && !instruction.isBlank()) {
      String label = "headline".equals(field) ? "헤드라인" : "본문";
      hint = instruction + (current == null || current.isBlank() ? "" : " 지금 " + label + ": " + current);
    }
    ChallengerCopyClient.Copy gen = copy.generate(t, hint);
    Tournament.Variant cur = t.getPendingChallenger() != null ? t.getPendingChallenger() : t.getChampion();
    List<String> headlines =
        gen.headlines().stream().filter(h -> clean(t, h, cur.getPrimaryText(), "headline")).limit(3).toList();
    List<String> texts =
        gen.primaryTexts().stream().filter(p -> clean(t, cur.getHeadline(), p, "primary_text")).limit(3).toList();
    return new Candidates(headlines, texts, "Gemini");
  }

  private boolean clean(Tournament t, String headline, String body, String field) {
    return rules.check(t, headline, body).violations().stream()
        .noneMatch(v -> BrandRuleChecker.BLOCK.equals(v.severity()) && field.equals(v.field()));
  }

  /** 콘텐츠 마케터와 팀장. 본인 검수 허용이 켜져 있으면 그 브랜드 담당 직원도. 끄면 본인 소재는 본인이 검수할 수 없다. */
  boolean canReview(Member me, Tournament t) {
    boolean self = selfReviewAllowed(me.getWorkspaceId());
    if (!self && me.getEmail().equals(t.getCreativeRequestedBy())) return false;
    if (me.getRole() == Role.LEAD || me.getRole() == Role.MEMBER_REVIEW) return true;
    String manager = brands.findById(t.getBrandProfileId()).map(BrandConnection::getManagerEmail).orElse(null);
    return self && me.getRole() == Role.MEMBER_PUBLISH && me.getEmail().equals(manager);
  }

  private String editBlocked(Tournament t) {
    if (t.getRounds().stream().anyMatch(r -> "running".equals(r.getStatus()))) {
      return "Meta에 올라간 실험은 소재를 고칠 수 없어요.";
    }
    if (t.getLaunchRequest() != null && "launching".equals(t.getLaunchRequest().getStatus())) {
      return "Meta에 올리는 중이라 소재를 고칠 수 없어요.";
    }
    String state = t.getExperimentState();
    if (state != null && !EDITABLE.contains(state)) return "이 상태에서는 소재를 고칠 수 없어요.";
    return null;
  }

  private void requireInReview(Tournament t) {
    requireReviewable(t);
    if (!ExperimentStates.IN_REVIEW.equals(t.getExperimentState())) throw conflict("검수 중인 소재가 아니에요. 화면을 새로 고쳐 주세요.");
    ExperimentStates.require(ExperimentStates.IN_REVIEW, ExperimentStates.CREATIVE_PREP);
  }

  private void requireReviewable(Tournament t) {
    if (t.getExperimentState() == null) throw conflict("이 실험은 검수 단계가 없어요.");
    String blocked = editBlocked(t);
    if (blocked != null) throw conflict(blocked);
  }

  private void notifySafely(List<String> to, String workspaceId, String kind, String message, Tournament t, String dedupe) {
    try {
      notifications.send(to, workspaceId, kind, message, "/ab-tests/" + t.getId() + "/creative", dedupe);
    } catch (RuntimeException e) {
      log.warn("알림을 저장하지 못했어요: {}", e.getMessage());
    }
  }

  private static void limit(String name, String value, int max) {
    int n = BrandRuleChecker.length(value);
    if (n < 1) throw bad(name + "을 입력해 주세요.");
    if (n > max) throw bad(name + "가 " + n + "자예요. " + max + "자 이하로 줄여 주세요.");
  }

  private static String text(String s) {
    return s == null ? "" : s.trim();
  }

  private static String blankToNull(String s) {
    return s == null || s.isBlank() ? null : s;
  }

  private Tournament load(Member me, String id) {
    return repository
        .findById(id)
        .filter(t -> me.getWorkspaceId().equals(t.getOwnerKey()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "실험을 찾지 못했어요."));
  }

  private static ResponseStatusException bad(String m) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, m);
  }

  private static ResponseStatusException conflict(String m) {
    return new ResponseStatusException(HttpStatus.CONFLICT, m);
  }
}
