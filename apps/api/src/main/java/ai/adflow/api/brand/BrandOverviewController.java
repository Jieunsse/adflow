package ai.adflow.api.brand;

import ai.adflow.api.plan.MonthlyPlanRepository;
import ai.adflow.api.store.brand.BrandProfile;
import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.tournament.Tournament;
import ai.adflow.api.tournament.TournamentRepository;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.Workspaces;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 브랜드 목록 카드와 브랜드 고르기에 쓰는 요약 (기능 10-1, 기능명세 1.2). 시작 준비 네 가지(광고 계정, 프로필,
 * 규칙, 첫 계획)와 진행 중 실험 수, 승인 대기 수를 한 번에 준다.
 */
@RestController
@RequestMapping("/brands/overview")
public class BrandOverviewController {

  public record Item(
      String id,
      String name,
      String managerEmail,
      boolean mine,
      boolean adAccountReady,
      boolean profileReady,
      boolean rulesReady,
      boolean planReady,
      long activeExperiments,
      long pendingApprovals) {}

  private final BrandProfileRepository profiles;
  private final BrandConnectionRepository connections;
  private final MonthlyPlanRepository plans;
  private final TournamentRepository tournaments;
  private final Workspaces workspaces;

  public BrandOverviewController(
      BrandProfileRepository profiles,
      BrandConnectionRepository connections,
      MonthlyPlanRepository plans,
      TournamentRepository tournaments,
      Workspaces workspaces) {
    this.profiles = profiles;
    this.connections = connections;
    this.plans = plans;
    this.tournaments = tournaments;
    this.workspaces = workspaces;
  }

  @GetMapping
  public Map<String, List<Item>> overview(@AuthenticationPrincipal Jwt jwt) {
    Member me = workspaces.current(jwt.getSubject());
    String ws = me.getWorkspaceId();
    Map<String, BrandConnection> conn =
        connections.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .collect(Collectors.toMap(BrandConnection::getId, Function.identity(), (a, b) -> a));
    List<Tournament> all = tournaments.findByOwnerKeyOrderByCreatedAtDesc(ws);
    Map<String, Boolean> hasPlan =
        plans.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .collect(Collectors.toMap(p -> p.getBrandProfileId(), p -> true, (a, b) -> a));

    List<Item> items =
        profiles.findByOwnerKeyOrderByUpdatedAtDesc(ws).stream()
            .map(
                p -> {
                  BrandConnection c = conn.get(p.getId());
                  List<Tournament> mine =
                      all.stream().filter(t -> p.getId().equals(t.getBrandProfileId())).toList();
                  return new Item(
                      p.getId(),
                      p.getName() == null ? "브랜드" : p.getName(),
                      c == null ? null : c.getManagerEmail(),
                      c != null && me.getEmail().equals(c.getManagerEmail()),
                      c != null && c.getAdAccountId() != null && c.getPageId() != null,
                      filled(p),
                      p.getPolicy() != null && p.getPolicy().isArray() && !p.getPolicy().isEmpty(),
                      hasPlan.containsKey(p.getId()),
                      mine.stream().filter(t -> !"completed".equals(t.getStatus())).count(),
                      mine.stream()
                          .filter(t -> t.getLaunchRequest() != null && "pending".equals(t.getLaunchRequest().getStatus()))
                          .count());
                })
            .toList();
    return Map.of("items", items);
  }

  private static boolean filled(BrandProfile p) {
    return notBlank(p.getBrandVoice()) || notBlank(p.getTone()) || notBlank(p.getBrandDescription());
  }

  private static boolean notBlank(String s) {
    return s != null && !s.isBlank();
  }
}
