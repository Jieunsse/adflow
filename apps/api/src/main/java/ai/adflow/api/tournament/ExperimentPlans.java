package ai.adflow.api.tournament;

import ai.adflow.api.plan.MonthlyPlan;
import ai.adflow.api.plan.MonthlyPlanRepository;
import ai.adflow.api.security.Role;
import ai.adflow.api.workspace.MemberRepository;
import java.time.Clock;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 실험 만들기가 읽는 월간 계획 (기능 1, 정책서 11.4). 계획의 묶음 JSON 을 읽기만 한다 — 계획을 고치는 일은
 * plan 패키지(기능 12)가 한다.
 *
 * <p>고객이 없는 브랜드는 계획 없이도 실험을 만들 수 있다 (게재 승인 검사와 같은 기준이다 — LaunchApprovalService).
 */
@Service
public class ExperimentPlans {

  /** 계획에 적는 목표는 글이라 광고 목표 코드와 글자로 맞춘다. 코드와 화면 이름 둘 다 인정한다. */
  private static final Map<String, List<String>> GOAL_NAMES =
      Map.of(
          "traffic", List.of("traffic", "사이트 방문 유도", "사이트 방문", "방문 유도", "트래픽"),
          "awareness", List.of("awareness", "브랜드 알리기", "브랜드 인지도", "인지도"),
          "engagement", List.of("engagement", "참여 늘리기", "참여 유도", "참여"),
          "leads_call", List.of("leads_call", "행동 유도", "전화 문의", "통화 유도", "문의"));

  static final int DEFAULT_DAYS = 7;
  private static final ZoneId KST = ZoneId.of("Asia/Seoul");
  private static final Set<String> NOT_COUNTED =
      Set.of(ExperimentStates.CANCELLED, ExperimentStates.REJECTED);

  public record Bundle(int index, String goal, String product, String axes, long budget, long used, long remaining) {}

  /** planRequired 가 true 인데 approved 가 false 면 이번 달에는 새 실험을 게재할 수 없다. */
  public record View(
      String month,
      boolean planRequired,
      boolean approved,
      Long budgetCap,
      long monthRemaining,
      List<Bundle> bundles) {}

  public record Resolved(String month, Integer bundleIndex) {}

  private final MonthlyPlanRepository plans;
  private final MemberRepository members;
  private final TournamentRepository tournaments;
  private final Clock clock;
  private final ObjectMapper json;

  public ExperimentPlans(
      MonthlyPlanRepository plans,
      MemberRepository members,
      TournamentRepository tournaments,
      Clock clock,
      ObjectMapper json) {
    this.plans = plans;
    this.members = members;
    this.tournaments = tournaments;
    this.clock = clock;
    this.json = json;
  }

  public String thisMonth() {
    return YearMonth.now(clock.withZone(KST)).toString();
  }

  /** 이번 달 승인된 계획의 묶음 목록. 묶음마다 남은 예산(계획의 묶음 예산 − 이 묶음 실험들의 예상 광고비). */
  public View view(String workspaceId, String brandId) {
    String month = thisMonth();
    boolean required = planRequired(workspaceId, brandId);
    MonthlyPlan plan = approvedPlan(workspaceId, brandId, month);
    if (plan == null) return new View(month, required, false, null, 0, List.of());

    List<Tournament> mine = tournaments.findByOwnerKeyAndBrandProfileIdOrderByCreatedAtDesc(workspaceId, brandId);
    List<Bundle> out = new ArrayList<>();
    JsonNode list = parse(plan.getBundles());
    for (int i = 0; i < list.size(); i++) {
      JsonNode b = list.get(i);
      long budget = Math.round(b.path("budget").asDouble(0));
      long used = 0;
      for (Tournament t : mine) {
        if (month.equals(t.getPlanMonth()) && Integer.valueOf(i).equals(t.getBundleIndex()) && counted(t)) {
          used += expectedCost(t);
        }
      }
      out.add(new Bundle(i, b.path("goal").asString(""), b.path("product").asString(""), b.path("axes").asString(""),
          budget, used, Math.max(0, budget - used)));
    }
    long all = 0;
    for (Tournament t : mine) if (month.equals(t.getPlanMonth()) && counted(t)) all += expectedCost(t);
    long cap = plan.getBudgetCap() == null ? 0 : plan.getBudgetCap();
    return new View(month, required, true, plan.getBudgetCap(), Math.max(0, cap - all), out);
  }

  /**
   * 새 실험이 계획 안에 있는지 서버가 확인한다. 계획이 필요한 브랜드만 검사하고, 통과하면 어느 묶음인지 돌려준다.
   * 계획에 없는 상품이나 목표는 저장할 수 없다 (정책서 11.4).
   */
  public Resolved check(String workspaceId, String brandId, String objective, String productName, Integer bundleIndex) {
    if (!planRequired(workspaceId, brandId)) return new Resolved(null, null);
    String month = thisMonth();
    MonthlyPlan plan = approvedPlan(workspaceId, brandId, month);
    if (plan == null) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "이번 달 승인된 광고 계획이 없어요. 고객에게 계획 승인을 요청해 주세요.");
    }
    JsonNode list = parse(plan.getBundles());
    int found = matchBundle(list, objective, productName, bundleIndex);
    if (found < 0) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "이 상품이나 목표는 이번 달 계획에 없어요. 월간 계획을 고쳐 고객에게 다시 승인받아 주세요.");
    }
    return new Resolved(month, found);
  }

  /** 묶음 번호를 줬으면 그 묶음이 맞아야 하고, 안 줬으면 목표·상품이 같은 첫 묶음. 없으면 -1. */
  static int matchBundle(JsonNode list, String objective, String productName, Integer index) {
    for (int i = 0; i < list.size(); i++) {
      if (index != null && index != i) continue;
      JsonNode b = list.get(i);
      if (sameProduct(b.path("product").asString(""), productName) && sameGoal(b.path("goal").asString(""), objective)) {
        return i;
      }
    }
    return -1;
  }

  static boolean sameProduct(String a, String b) {
    return a != null && b != null && !a.isBlank() && a.trim().equalsIgnoreCase(b.trim());
  }

  static boolean sameGoal(String planGoal, String objective) {
    if (planGoal == null || planGoal.isBlank() || objective == null) return false;
    String g = planGoal.trim().toLowerCase();
    // 계획에 자유롭게 적은 목표(어느 광고 목표 이름과도 안 맞는 글)는 글자로 비교할 수 없어 막지 않는다.
    boolean known = GOAL_NAMES.values().stream().anyMatch(names -> names.stream().anyMatch(n -> n.toLowerCase().equals(g)));
    if (!known) return true;
    return GOAL_NAMES.getOrDefault(objective, List.of(objective)).stream().anyMatch(n -> n.toLowerCase().equals(g));
  }

  /**
   * 같은 브랜드·상품·목표에서 "효과 없음"으로 끝난 바꾸는 요소 (정책서 9.2). 요소마다 몇 번 끝났는지. 화면은 이
   * 요소를 흐리게 보여 준다.
   */
  public Map<String, Integer> noEffectElements(String workspaceId, String brandId, String objective, String productName) {
    Map<String, Integer> out = new LinkedHashMap<>();
    for (Tournament t : tournaments.findByOwnerKeyAndBrandProfileIdOrderByCreatedAtDesc(workspaceId, brandId)) {
      if (!sameProduct(t.getProductName(), productName) || !java.util.Objects.equals(t.getObjective(), objective)) continue;
      for (TourRound r : t.getRounds()) {
        if ("settled".equals(r.getStatus()) && r.getVerdict() != null && !"winner".equals(r.getVerdict().getState())
            && r.getAxis() != null) {
          out.merge(r.getAxis(), 1, Integer::sum);
        }
      }
    }
    return out;
  }

  private boolean planRequired(String workspaceId, String brandId) {
    return !members
        .findByWorkspaceIdAndRoleAndBrandProfileIdAndRemovedAtIsNull(workspaceId, Role.CLIENT, brandId)
        .isEmpty();
  }

  private MonthlyPlan approvedPlan(String workspaceId, String brandId, String month) {
    return plans
        .findById(MonthlyPlanRepository.idOf(brandId, month))
        .filter(p -> workspaceId.equals(p.getOwnerKey()))
        .filter(p -> MonthlyPlan.APPROVED.equals(p.getStatus()))
        .orElse(null);
  }

  private JsonNode parse(String bundles) {
    try {
      JsonNode n = json.readTree(bundles == null || bundles.isBlank() ? "[]" : bundles);
      return n.isArray() ? n : json.createArrayNode();
    } catch (JacksonException e) {
      return json.createArrayNode();
    }
  }

  private static boolean counted(Tournament t) {
    return !NOT_COUNTED.contains(t.getExperimentState());
  }

  /** 예상 광고비 = 하루 예산 × 기간. */
  static long expectedCost(Tournament t) {
    int days = t.getExperimentDays() != null ? t.getExperimentDays() : DEFAULT_DAYS;
    return Math.round((t.getDailyBudget() == null ? 0 : t.getDailyBudget()) * days);
  }
}
