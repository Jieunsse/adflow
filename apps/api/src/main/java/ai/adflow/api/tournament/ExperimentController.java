package ai.adflow.api.tournament;

import ai.adflow.api.workspace.Workspaces;
import java.util.List;
import java.util.Map;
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

/** 실험 만들기 화면이 읽는 것들 (기능 1). 저장은 실험 만들기 경로가 하고, 여기서는 읽기와 검사만 한다. */
@RestController
@RequestMapping("/experiments")
public class ExperimentController {

  private static final List<String> ELEMENTS = List.of("headline", "primary_text", "image", "cta");

  private final ExperimentPlans plans;
  private final HypothesisDrafts drafts;
  private final Workspaces workspaces;

  public ExperimentController(ExperimentPlans plans, HypothesisDrafts drafts, Workspaces workspaces) {
    this.plans = plans;
    this.drafts = drafts;
    this.workspaces = workspaces;
  }

  /** 이번 달 승인된 계획의 묶음 목록(목표, 상품, 남은 예산). */
  @GetMapping("/bundles")
  public ExperimentPlans.View bundles(@AuthenticationPrincipal Jwt jwt, @RequestParam String brandProfileId) {
    return plans.view(workspaces.current(jwt.getSubject()).getWorkspaceId(), brandProfileId);
  }

  public record CheckRequest(String brandProfileId, String objective, String productName, Integer bundleIndex, String hypothesis, String element) {}

  /**
   * 저장하기 전 검사. 실험을 저장하는 길(Next)이 먼저 부른다. 계획에 없는 상품·목표, 비어 있거나 길이가 맞지
   * 않은 가설, 요소 둘 이상을 거절한다.
   */
  @PostMapping("/check")
  public ExperimentPlans.Resolved check(@AuthenticationPrincipal Jwt jwt, @RequestBody CheckRequest body) {
    String hypothesis = body.hypothesis() == null ? "" : body.hypothesis().trim();
    if (hypothesis.isEmpty()) throw bad("무엇을 확인하려는지 한 줄만 적어 주세요.");
    if (hypothesis.length() < HypothesisDrafts.MIN_LEN || hypothesis.length() > HypothesisDrafts.MAX_LEN) {
      throw bad("가설은 10자 이상 120자 이하로 적어 주세요.");
    }
    if (body.element() == null || !ELEMENTS.contains(body.element())) {
      throw bad("한 번에 하나만 바꿔야 이긴 이유를 알 수 있어요. 바꾸는 요소를 하나 골라 주세요.");
    }
    return plans.check(
        workspaces.current(jwt.getSubject()).getWorkspaceId(),
        body.brandProfileId(),
        body.objective(),
        body.productName(),
        body.bundleIndex());
  }

  public record DraftRequest(String brandProfileId, String productName, String objective, String element, String brandDescription, String productDescription) {}

  /** 가설 초안 3개와 각 근거. */
  @PostMapping("/hypothesis-drafts")
  public Map<String, List<HypothesisDrafts.Draft>> hypothesisDrafts(
      @AuthenticationPrincipal Jwt jwt, @RequestBody DraftRequest body) {
    if (body.element() != null && !ELEMENTS.contains(body.element())) throw bad("바꾸는 요소를 다시 골라 주세요.");
    List<HypothesisDrafts.Draft> out =
        drafts.draft(
            workspaces.current(jwt.getSubject()).getWorkspaceId(),
            new HypothesisDrafts.Input(
                body.brandProfileId(), body.productName(), body.objective(), body.element(),
                body.brandDescription(), body.productDescription()));
    return Map.of("drafts", out);
  }

  /** 이미 "효과 없음"으로 끝난 바꾸는 요소 (정책서 9.2). 요소 → 끝난 횟수. */
  @GetMapping("/tried-elements")
  public Map<String, Integer> triedElements(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam String brandProfileId,
      @RequestParam String objective,
      @RequestParam String productName) {
    return plans.noEffectElements(
        workspaces.current(jwt.getSubject()).getWorkspaceId(), brandProfileId, objective, productName);
  }

  private static ResponseStatusException bad(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }
}
