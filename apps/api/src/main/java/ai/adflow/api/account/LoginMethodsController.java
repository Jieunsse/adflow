package ai.adflow.api.account;

import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 고객 설정 › 로그인 방법 (/portal/settings). 고객 역할만 쓴다(SecurityConfig 의 /portal/**). */
@RestController
@RequestMapping("/portal/login-methods")
public class LoginMethodsController {

  public record ProviderRequest(String provider) {}

  private final LoginMethods methods;

  public LoginMethodsController(LoginMethods methods) {
    this.methods = methods;
  }

  @GetMapping
  public Map<String, Object> list(@AuthenticationPrincipal Jwt jwt) {
    return Map.of("email", jwt.getSubject(), "methods", methods.state(jwt.getSubject()));
  }

  @PutMapping
  public Map<String, Boolean> connect(@AuthenticationPrincipal Jwt jwt, @RequestBody ProviderRequest body) {
    methods.connect(jwt.getSubject(), body.provider());
    return Map.of("ok", true);
  }

  @DeleteMapping
  public Map<String, Boolean> disconnect(@AuthenticationPrincipal Jwt jwt, @RequestParam("provider") String provider) {
    methods.disconnect(jwt.getSubject(), provider);
    return Map.of("ok", true);
  }
}
