package ai.adflow.api.me;

import ai.adflow.api.connection.MetaConnectionRepository;
import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.MemberRepository;
import ai.adflow.api.workspace.Workspaces;
import jakarta.transaction.Transactional;
import java.util.HashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/me")
public class MeController {

  private final MetaConnectionRepository repository;
  private final Workspaces workspaces;
  private final MemberRepository members;
  private final BrandProfileRepository profiles;

  /** 활성 브랜드 값 "all" = 내 담당 브랜드 전체 (기능명세 1.2). */
  public static final String ALL_BRANDS = "all";

  public record ActiveBrandRequest(String brandId) {}

  public MeController(
      MetaConnectionRepository repository,
      Workspaces workspaces,
      MemberRepository members,
      BrandProfileRepository profiles) {
    this.repository = repository;
    this.workspaces = workspaces;
    this.members = members;
    this.profiles = profiles;
  }

  /** 마지막으로 고른 브랜드. 한 번도 안 골랐으면 brandId 가 null 이다. */
  @GetMapping("/active-brand")
  public Map<String, String> activeBrand(@AuthenticationPrincipal Jwt jwt) {
    Map<String, String> out = new HashMap<>();
    out.put("brandId", workspaces.current(jwt.getSubject()).getActiveBrandId());
    return out;
  }

  @PutMapping("/active-brand")
  @Transactional
  public Map<String, String> saveActiveBrand(
      @AuthenticationPrincipal Jwt jwt, @RequestBody ActiveBrandRequest body) {
    Member me = workspaces.current(jwt.getSubject());
    String id = body.brandId() == null ? "" : body.brandId().trim();
    boolean mine =
        ALL_BRANDS.equals(id)
            || profiles.findById(id).filter(p -> me.getWorkspaceId().equals(p.getOwnerKey())).isPresent();
    if (!mine) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "이 워크스페이스의 브랜드만 고를 수 있어요.");
    }
    me.setActiveBrandId(id);
    members.save(me);
    return Map.of("brandId", id);
  }

  @GetMapping
  public Map<String, String> me(@AuthenticationPrincipal Jwt jwt) {
    Member member = workspaces.current(jwt.getSubject());
    String email = jwt.getClaimAsString("email");
    return Map.of(
        "ownerKey", jwt.getSubject(),
        "workspaceId", member.getWorkspaceId(),
        "email", email == null ? "" : email,
        "role", member.getRole().displayName());
  }

  /** 자격증명 교체·삭제는 팀장만 (설계 §4 인가). */
  @DeleteMapping("/meta-connection")
  @PreAuthorize("hasRole('LEAD')")
  public ResponseEntity<Void> deleteConnection(@AuthenticationPrincipal Jwt jwt) {
    repository.deleteById(jwt.getSubject());
    return ResponseEntity.noContent().build();
  }
}
