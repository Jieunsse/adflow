package ai.adflow.api.tournament;

import ai.adflow.api.brand.BrandConnection;
import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.store.sop.BrandRuleChecker;
import java.util.Objects;
import org.springframework.stereotype.Component;

/**
 * 게재 요청 전 검사 12가지 (정책서 11.1). 순서대로 돌려 처음 걸린 하나만 돌려준다. 걸린 항목마다 사람이 읽는
 * 안내와, 고칠 수 있는 화면 경로를 함께 준다.
 *
 * <p>11번 "시작일이 오늘 이후"는 검사하지 않는다 — 광고는 승인하는 순간 시작하고 시작일을 고르는 칸이 없다.
 * 시작일 칸을 만들 때 같이 넣는다.
 */
@Component
public class LaunchChecks {

  public static final double MIN_DAILY_BUDGET = 10_000;

  /** fixPath: 고칠 수 있는 화면(없으면 null). */
  public record Failure(String code, String message, String fixPath) {}

  private final BrandConnectionRepository brands;
  private final CreativeRules rules;
  private final AdAccountReader accounts;

  public LaunchChecks(BrandConnectionRepository brands, CreativeRules rules, AdAccountReader accounts) {
    this.brands = brands;
    this.rules = rules;
    this.accounts = accounts;
  }

  /** 통과하면 null. */
  public Failure first(Tournament t, boolean aiLabelConfirmed) {
    String status = t.getLaunchRequest() == null ? null : t.getLaunchRequest().getStatus();
    String creative = "/ab-tests/" + t.getId() + "/creative";

    // 1. 이미 보내는 중
    if (LaunchApprovalService.PENDING.equals(status) || LaunchApprovalService.LAUNCHING.equals(status)) {
      return new Failure("sending", "요청을 보내는 중이에요.", null);
    }
    if (t.getRounds().stream().anyMatch(r -> "running".equals(r.getStatus()))) {
      return new Failure("running", "이미 진행 중인 실험이 있어요. 판정이 끝난 뒤에 요청해 주세요.", null);
    }
    // 2. 광고 계정과 페이지 연결
    BrandConnection c = brands.findById(t.getBrandProfileId()).orElse(null);
    if (c == null || c.getAdAccountId() == null || c.getPageId() == null) {
      return new Failure("connection", "광고 계정과 페이지가 연결되지 않았어요. 설정에서 연결해 주세요.", "/connect");
    }
    // 3·4. 광고 계정 상태와 결제 수단
    String token = t.getDelivery() == null ? null : t.getDelivery().getAccessToken();
    AdAccountReader.Status account = accounts.read(c.getAdAccountId(), token);
    if (!account.active()) {
      return new Failure("account", "광고 계정에 문제가 있어요. Meta 광고 관리자에서 계정 상태를 확인해 주세요.", "https://business.facebook.com/adsmanager");
    }
    if (!account.hasPayment()) {
      return new Failure("payment", "Meta 광고 계정에 결제 수단이 없어요. 결제 수단을 추가해 주세요.", "https://business.facebook.com/billing_hub");
    }
    // 5. 소재 2개 완성
    Tournament.Variant v = t.getPendingChallenger();
    if (v == null || blank(v.getHeadline()) || blank(v.getPrimaryText())) {
      return new Failure("creative", "소재가 아직 다 만들어지지 않았어요.", creative);
    }
    // 새 실험은 검수를 마쳐야 요청할 수 있다 (정책서 9.6). 예전 실험은 검수 단계가 없다.
    String state = t.getExperimentState();
    boolean inReview = ExperimentStates.IN_REVIEW.equals(state);
    if ((inReview || ExperimentStates.CREATIVE_PREP.equals(state)) && t.getCreativeReviewedBy() == null) {
      return new Failure(
          "review",
          inReview ? "소재를 검수하는 중이에요. 검수가 끝나면 게재를 요청해 주세요." : "소재 검수가 아직이에요. 소재 화면에서 검수를 요청해 주세요.",
          creative);
    }
    // 6. 바꾸는 요소 하나만 다름 (새 실험만 — 예전 실험은 요소를 모른다)
    if (t.getChangeElement() != null && !onlyElementDiffers(t)) {
      return new Failure("diff", "두 소재가 바꾸는 요소 말고도 달라요. 다른 부분을 맞춰 주세요.", creative);
    }
    // 7. 브랜드 규칙 — 막기 하나라도 있으면 요청할 수 없다
    BrandRuleChecker.Violation block =
        rules.check(t).violations().stream().filter(x -> BrandRuleChecker.BLOCK.equals(x.severity())).findFirst().orElse(null);
    if (block != null) {
      return new Failure("rules", block.message(), creative);
    }
    // 8. 도착 주소
    TournamentDelivery d = t.getDelivery();
    if (d == null || d.getLinkUrl() == null || !d.getLinkUrl().startsWith("https://")) {
      return new Failure("link", "도착 주소는 https://로 시작해야 해요.", null);
    }
    // 9. 타겟 국가
    if (d.getCountries() == null || d.getCountries().isEmpty()) {
      return new Failure("countries", "광고를 보여 줄 나라를 하나 이상 골라 주세요.", null);
    }
    // 10. 하루 예산
    if (t.getDailyBudget() == null || t.getDailyBudget() < MIN_DAILY_BUDGET) {
      return new Failure("budget", "하루 예산은 1만 원 이상이어야 해요.", null);
    }
    // 12. AI 생성 표시 확인 (정책서 23.6)
    if (t.getCreativeAi() != null && !aiLabelConfirmed) {
      return new Failure("ai-label", "AI로 만든 소재예요. 표시 여부를 확인해 주세요.", null);
    }
    return null;
  }

  static boolean onlyElementDiffers(Tournament t) {
    Tournament.Variant a = t.getChampion();
    Tournament.Variant b = t.getPendingChallenger();
    if (a == null) return true;
    String e = t.getChangeElement();
    boolean headline = Objects.equals(a.getHeadline(), b.getHeadline());
    boolean body = Objects.equals(a.getPrimaryText(), b.getPrimaryText());
    boolean image = Objects.equals(a.getImageUrl(), b.getImageUrl());
    return switch (e) {
      case "headline" -> body && image;
      case "primary_text" -> headline && image;
      case "image" -> headline && body;
      default -> headline && body && image;
    };
  }

  private static boolean blank(String s) {
    return s == null || s.isBlank();
  }
}
