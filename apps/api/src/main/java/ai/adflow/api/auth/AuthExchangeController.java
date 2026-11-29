package ai.adflow.api.auth;

import ai.adflow.api.account.LoginMethods;
import ai.adflow.api.connection.MetaConnection;
import ai.adflow.api.connection.MetaConnectionRepository;
import ai.adflow.api.security.Role;
import ai.adflow.api.security.TokenIssuer;
import ai.adflow.api.workspace.Invites;
import ai.adflow.api.workspace.Workspaces;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 로그인은 NextAuth 가 한다(Meta OAuth 토큰이 거기서만 나온다). 이 엔드포인트는 그 결과를 받아 Meta
 * 연결을 영속하고 우리 JWT 를 발급한다.
 *
 * <p>JWT 가 없는 상태에서 호출되므로 리소스 서버 인증 대신 내부 시크릿으로 지킨다.
 */
@RestController
@RequestMapping("/auth")
public class AuthExchangeController {

  /** 영속 제외 sentinel — 둘러보기 게스트는 백엔드를 쓰지 않는다 (ADR-033). */
  private static final String GUEST_OWNER = "guest@adflow.local";

  private final MetaConnectionRepository repository;
  private final TokenIssuer tokenIssuer;
  private final Workspaces workspaces;
  private final Invites invites;
  private final LoginMethods loginMethods;

  public AuthExchangeController(
      MetaConnectionRepository repository,
      TokenIssuer tokenIssuer,
      Workspaces workspaces,
      Invites invites,
      LoginMethods loginMethods) {
    this.repository = repository;
    this.tokenIssuer = tokenIssuer;
    this.workspaces = workspaces;
    this.invites = invites;
    this.loginMethods = loginMethods;
  }

  @PostMapping("/exchange")
  public ResponseEntity<ExchangeResponse> exchange(
      @Valid @RequestBody ExchangeRequest request) {

    if (GUEST_OWNER.equals(request.ownerKey()) || GUEST_OWNER.equals(request.email())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "둘러보기 게스트는 토큰을 발급받지 않아요.");
    }

    // 고객 로그인은 이미 고객으로 등록된 사람만 받는다. 소속이 없을 때 새 워크스페이스를 만들어 주면 아무 구글 계정이나
    // 팀장으로 들어온다.
    if (Boolean.TRUE.equals(request.client())) {
      // 초대받은 이메일로 처음 로그인하면 이때 고객 구성원이 된다 (기능 11).
      invites.activate(request.email());
      if (workspaces.find(request.email()).filter(m -> m.getRole() == Role.CLIENT).isEmpty()) {
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "고객으로 등록되지 않은 이메일이에요.");
      }
      if (!loginMethods.recordLogin(request.email(), request.provider())) {
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "설정에서 연결을 끊은 로그인 방법이에요. 다른 방법으로 로그인해 주세요.");
      }
    }
    // 역할은 요청이 아니라 소속에서 정한다. 요청의 역할을 믿으면 누구나 팀장으로 들어온다.
    Role role = workspaces.current(request.email()).getRole();
    persist(request, role);

    TokenIssuer.Issued issued = tokenIssuer.issue(request.ownerKey(), request.email(), role);
    return ResponseEntity.ok(
        new ExchangeResponse(
            issued.token(),
            issued.expiresAt(),
            issued.refreshToken(),
            issued.refreshExpiresAt(),
            role.displayName()));
  }


  private void persist(ExchangeRequest request, Role role) {
    MetaConnection entity = repository.findById(request.ownerKey()).orElseGet(MetaConnection::new);
    entity.setOwnerKey(request.ownerKey());
    entity.setEmail(request.email());
    entity.setRole(role);
    entity.setUpdatedAt(Instant.now());

    ExchangeRequest.MetaConnectionPayload meta = request.metaConnection();
    if (meta != null) {
      entity.setAccessToken(meta.accessToken());
      entity.setIgAccessToken(meta.igAccessToken());
      entity.setAdAccountId(meta.adAccountId());
      entity.setAdAccountName(meta.adAccountName());
      entity.setPageId(meta.pageId());
      entity.setPageName(meta.pageName());
      entity.setPixelId(meta.pixelId());
      entity.setPixelName(meta.pixelName());
      entity.setIgUserId(meta.igUserId());
      entity.setIgUsername(meta.igUsername());
    }
    repository.save(entity);
  }
}
