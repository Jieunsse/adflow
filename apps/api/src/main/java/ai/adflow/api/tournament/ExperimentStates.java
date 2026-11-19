package ai.adflow.api.tournament;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 실험 상태와 바꾸는 규칙 (정책서 9.5·9.6). 위 표에 없는 바꾸기는 서버가 거절한다.
 *
 * <p>소재 화면(묶음 B)이 "검수 중"으로 바꾸는 API 를 만들 때 {@link #require} 로 전이를 검사한다.
 */
public final class ExperimentStates {

  public static final String DRAFTING = "drafting";
  public static final String CREATIVE_PREP = "creative_prep";
  public static final String IN_REVIEW = "in_review";
  public static final String AWAITING_APPROVAL = "awaiting_approval";
  public static final String REJECTED = "rejected";
  public static final String META_REVIEW = "meta_review";
  public static final String META_REJECTED = "meta_rejected";
  public static final String RUNNING = "running";
  public static final String PAUSED = "paused";
  public static final String DECIDED = "decided";
  public static final String UNDECIDABLE = "undecidable";
  public static final String CANCELLED = "cancelled";

  private static final Map<String, Set<String>> NEXT =
      Map.ofEntries(
          Map.entry(DRAFTING, Set.of(CREATIVE_PREP, CANCELLED)),
          Map.entry(CREATIVE_PREP, Set.of(IN_REVIEW, AWAITING_APPROVAL, CANCELLED)),
          Map.entry(IN_REVIEW, Set.of(CREATIVE_PREP)),
          Map.entry(AWAITING_APPROVAL, Set.of(META_REVIEW, RUNNING, REJECTED, CREATIVE_PREP)),
          Map.entry(REJECTED, Set.of(AWAITING_APPROVAL, CREATIVE_PREP, CANCELLED)),
          Map.entry(META_REVIEW, Set.of(RUNNING, META_REJECTED)),
          Map.entry(META_REJECTED, Set.of(AWAITING_APPROVAL)),
          Map.entry(RUNNING, Set.of(DECIDED, UNDECIDABLE, PAUSED, META_REJECTED)),
          Map.entry(PAUSED, Set.of(RUNNING, UNDECIDABLE)),
          // 판정 불가는 기간·예산을 한 번 늘리면 다시 진행 중이 된다. 늘리지 않으면 마지막 상태다.
          Map.entry(UNDECIDABLE, Set.of(RUNNING)),
          Map.entry(DECIDED, Set.of()),
          Map.entry(CANCELLED, Set.of()));

  /** 아직 Meta 에 올리기 전인 상태. 이 동안에는 자동으로 다음 소재 초안을 만들지 않는다. */
  private static final Set<String> BEFORE_LAUNCH =
      Set.of(DRAFTING, CREATIVE_PREP, IN_REVIEW, AWAITING_APPROVAL, REJECTED, CANCELLED);

  private ExperimentStates() {}

  public static boolean canMove(String from, String to) {
    return NEXT.getOrDefault(from, Set.of()).contains(to);
  }

  /** 못 바꾸면 409. 호출하는 쪽이 그대로 던진다. */
  public static void require(String from, String to) {
    if (!canMove(from, to)) {
      throw new org.springframework.web.server.ResponseStatusException(
          org.springframework.http.HttpStatus.CONFLICT, "지금 상태에서는 바꿀 수 없어요. 화면을 새로 고쳐 주세요.");
    }
  }

  public static boolean beforeLaunch(String state) {
    return state != null && BEFORE_LAUNCH.contains(state);
  }

  public static List<String> all() {
    return List.of(DRAFTING, CREATIVE_PREP, IN_REVIEW, AWAITING_APPROVAL, REJECTED, META_REVIEW, META_REJECTED,
        RUNNING, PAUSED, DECIDED, UNDECIDABLE, CANCELLED);
  }

  /**
   * 화면에 내보낼 상태. 게재 전 상태는 게재 요청(승인 대기·반려)을 따라간다. 전체 저장이 이 값을 그대로 되써도
   * 같은 계산을 거치므로 어긋나지 않는다.
   */
  static String shown(String stored, String launchStatus) {
    if (stored == null) return null;
    if (!Set.of(CREATIVE_PREP, IN_REVIEW, AWAITING_APPROVAL, REJECTED).contains(stored)) return stored;
    if (launchStatus == null) return AWAITING_APPROVAL.equals(stored) || REJECTED.equals(stored) ? CREATIVE_PREP : stored;
    return switch (launchStatus) {
      case "rejected" -> REJECTED;
      case "pending", "launching", "failed" -> AWAITING_APPROVAL;
      default -> stored;
    };
  }
}
