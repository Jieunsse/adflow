package ai.adflow.api.tournament;

import ai.adflow.api.workspace.Workspaces;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 소재 화면(기능 2)과 승인 화면(기능 7)이 읽고 쓰는 것들. 역할 검사는 서비스가 한다. */
@RestController
@RequestMapping("/experiments")
public class CreativeController {

  private final CreativeService creative;
  private final ApprovalsService approvals;
  private final Workspaces workspaces;

  public CreativeController(CreativeService creative, ApprovalsService approvals, Workspaces workspaces) {
    this.creative = creative;
    this.approvals = approvals;
    this.workspaces = workspaces;
  }

  @GetMapping("/{id}/creative")
  public CreativeService.View view(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
    return creative.view(workspaces.current(jwt.getSubject()), id);
  }

  @PostMapping("/{id}/creative")
  public CreativeService.View save(
      @AuthenticationPrincipal Jwt jwt, @PathVariable String id, @RequestBody CreativeService.Save body) {
    var me = workspaces.current(jwt.getSubject());
    creative.save(me, id, body);
    return creative.view(me, id);
  }

  public record CandidateRequest(String field, String instruction, String current) {}

  @PostMapping("/{id}/creative/candidates")
  public CreativeService.Candidates candidates(
      @AuthenticationPrincipal Jwt jwt, @PathVariable String id, @RequestBody CandidateRequest body) {
    return creative.candidates(workspaces.current(jwt.getSubject()), id, body.field(), body.instruction(), body.current());
  }

  @PostMapping("/{id}/creative/request-review")
  public CreativeService.View requestReview(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
    var me = workspaces.current(jwt.getSubject());
    creative.requestReview(me, id);
    return creative.view(me, id);
  }

  @PostMapping("/{id}/creative/complete-review")
  public CreativeService.View completeReview(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
    var me = workspaces.current(jwt.getSubject());
    creative.completeReview(me, id);
    return creative.view(me, id);
  }

  @PostMapping("/{id}/creative/withdraw-review")
  public CreativeService.View withdrawReview(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
    var me = workspaces.current(jwt.getSubject());
    creative.withdrawReview(me, id);
    return creative.view(me, id);
  }

  @GetMapping("/review-settings")
  public Map<String, Boolean> reviewSettings(@AuthenticationPrincipal Jwt jwt) {
    return Map.of("selfReviewAllowed", creative.selfReviewAllowed(workspaces.current(jwt.getSubject()).getWorkspaceId()));
  }

  public record ReviewSettingsRequest(boolean selfReviewAllowed) {}

  @PutMapping("/review-settings")
  public Map<String, Boolean> setReviewSettings(@AuthenticationPrincipal Jwt jwt, @RequestBody ReviewSettingsRequest body) {
    return Map.of("selfReviewAllowed", creative.setSelfReviewAllowed(workspaces.current(jwt.getSubject()), body.selfReviewAllowed()));
  }

  /** 승인 화면 탭 세 개의 내용. scope=mine 이면 내가 담당하는 브랜드만. */
  @GetMapping("/approvals")
  public ApprovalsService.Lists approvals(
      @AuthenticationPrincipal Jwt jwt, @RequestParam(value = "scope", required = false) String scope) {
    return approvals.list(workspaces.current(jwt.getSubject()), "mine".equals(scope));
  }
}
