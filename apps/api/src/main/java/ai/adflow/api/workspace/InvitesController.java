package ai.adflow.api.workspace;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 고객 초대 만들기·목록·취소 (기능 11). 브랜드 상세의 담당 탭이 쓴다. */
@RestController
@RequestMapping("/workspace/invites")
public class InvitesController {

  public record CreateRequest(String email, String brandProfileId) {}

  public record InviteView(String id, String email, String brandProfileId, Instant createdAt, Instant expiresAt) {
    static InviteView of(Invite i) {
      return new InviteView(i.getId(), i.getEmail(), i.getBrandProfileId(), i.getCreatedAt(), i.getExpiresAt());
    }
  }

  private final Invites invites;
  private final Workspaces workspaces;

  public InvitesController(Invites invites, Workspaces workspaces) {
    this.invites = invites;
    this.workspaces = workspaces;
  }

  @GetMapping
  public Map<String, List<InviteView>> list(
      @AuthenticationPrincipal Jwt jwt, @RequestParam("brandProfileId") String brandProfileId) {
    String ws = workspaces.idOf(jwt);
    return Map.of("items", invites.openFor(ws, brandProfileId).stream().map(InviteView::of).toList());
  }

  @PostMapping
  public InviteView create(@AuthenticationPrincipal Jwt jwt, @RequestBody CreateRequest body) {
    Member me = workspaces.current(jwt.getSubject());
    return InviteView.of(invites.create(me, body.email(), body.brandProfileId()));
  }

  @DeleteMapping("/{id}")
  public Map<String, Boolean> cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
    invites.cancel(workspaces.current(jwt.getSubject()), id);
    return Map.of("ok", true);
  }
}
