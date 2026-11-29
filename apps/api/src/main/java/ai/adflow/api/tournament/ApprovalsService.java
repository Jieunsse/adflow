package ai.adflow.api.tournament;

import ai.adflow.api.brand.BrandConnection;
import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.security.Role;
import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.store.sop.BrandRuleChecker;
import ai.adflow.api.workspace.Member;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * 승인 화면 (기능 7-1·7-2)이 한 번에 읽는 목록. 탭 셋(승인할 것·검수할 것·내가 요청한 것)과, 승인 상세 오른쪽
 * 패널에 필요한 값(예산·규칙 검사·걸린 검사 하나)을 같이 준다. Meta 검토 탭은 캠페인 목록 API 를 따로 쓴다.
 *
 * <p>scope=mine 은 내가 담당하는 브랜드만 거른다(사이드바 "내 담당 브랜드 전체").
 */
@Service
public class ApprovalsService {

  public record Entry(
      Tournament tournament,
      String brandName,
      boolean canApprove,
      boolean canReview,
      LaunchApprovalService.Budget budget,
      CreativeService.Check check,
      LaunchChecks.Failure failure,
      double estimatedTotal) {}

  public record Lists(List<Entry> toApprove, List<Entry> toReview, List<Entry> mine) {}

  private final TournamentRepository repository;
  private final BrandConnectionRepository brands;
  private final BrandProfileRepository profiles;
  private final LaunchApprovalService approvals;
  private final LaunchChecks checks;
  private final CreativeRules rules;
  private final CreativeService creative;

  public ApprovalsService(
      TournamentRepository repository,
      BrandConnectionRepository brands,
      BrandProfileRepository profiles,
      LaunchApprovalService approvals,
      LaunchChecks checks,
      CreativeRules rules,
      CreativeService creative) {
    this.repository = repository;
    this.brands = brands;
    this.profiles = profiles;
    this.approvals = approvals;
    this.checks = checks;
    this.rules = rules;
    this.creative = creative;
  }

  public Lists list(Member me, boolean onlyMine) {
    String ws = me.getWorkspaceId();
    Map<String, String> manager =
        brands.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .filter(b -> b.getManagerEmail() != null)
            .collect(Collectors.toMap(BrandConnection::getId, BrandConnection::getManagerEmail, (a, b) -> a));
    Map<String, String> names =
        profiles.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .collect(Collectors.toMap(p -> p.getId(), p -> p.getName() == null ? "" : p.getName(), (a, b) -> a));

    List<Tournament> all =
        repository.findByOwnerKeyOrderByCreatedAtDesc(ws).stream()
            .filter(t -> !onlyMine || me.getEmail().equals(manager.get(t.getBrandProfileId())))
            .toList();

    Function<Tournament, String> requestedAt =
        t -> t.getLaunchRequest() == null || t.getLaunchRequest().getRequestedAt() == null ? "" : t.getLaunchRequest().getRequestedAt();

    List<Entry> toApprove =
        all.stream()
            .filter(t -> t.getLaunchRequest() != null && LaunchApprovalService.PENDING.equals(t.getLaunchRequest().getStatus()))
            .filter(t -> canApprove(me, manager.get(t.getBrandProfileId())))
            .sorted(Comparator.comparing(requestedAt))
            .map(t -> entry(me, t, names, true))
            .toList();

    List<Entry> toReview =
        all.stream()
            .filter(t -> ExperimentStates.IN_REVIEW.equals(t.getExperimentState()))
            .filter(t -> creative.canReview(me, t))
            .map(t -> entry(me, t, names, false))
            .toList();

    List<Entry> mine =
        all.stream()
            .filter(t -> t.getLaunchRequest() != null && me.getEmail().equals(t.getLaunchRequest().getRequestedBy()))
            .filter(t -> !LaunchApprovalService.LAUNCHING.equals(t.getLaunchRequest().getStatus()))
            .sorted(Comparator.comparing(requestedAt).reversed())
            .map(t -> entry(me, t, names, false))
            .toList();
    return new Lists(toApprove, toReview, mine);
  }

  private Entry entry(Member me, Tournament t, Map<String, String> names, boolean detail) {
    BrandRuleChecker.Result r = rules.check(t);
    LaunchApprovalService.Budget budget = approvals.budget(me, t);
    // 걸린 검사는 승인 대기 상세에서만 다시 돌린다. 이미 요청한 뒤라 "요청 중" 검사는 건너뛰고 본다.
    LaunchChecks.Failure failure = detail ? failureAfterRequest(t) : null;
    String manager = brands.findById(t.getBrandProfileId()).map(BrandConnection::getManagerEmail).orElse(null);
    return new Entry(
        t,
        names.getOrDefault(t.getBrandProfileId(), ""),
        canApprove(me, manager),
        creative.canReview(me, t),
        budget,
        new CreativeService.Check(r.blocks(), r.warns(), r.violations()),
        failure,
        budget.cost());
  }

  /** 요청이 이미 들어간 실험이라 1번(요청 중) 검사는 빼고 본다. 처음 걸린 하나만. */
  private LaunchChecks.Failure failureAfterRequest(Tournament t) {
    LaunchChecks.Failure f = checks.first(t, t.getLaunchRequest() != null && t.getLaunchRequest().getAiConfirmedBy() != null);
    return f != null && "sending".equals(f.code()) ? null : f;
  }

  private static boolean canApprove(Member me, String managerEmail) {
    return me.getRole() == Role.LEAD || (me.getRole() == Role.MEMBER_PUBLISH && me.getEmail().equals(managerEmail));
  }
}
