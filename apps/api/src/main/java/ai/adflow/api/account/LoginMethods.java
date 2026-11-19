package ai.adflow.api.account;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** 고객 로그인 방법 연결·끊기 (정책서 3.1, 기능명세 11-0-1). 마지막 하나는 끊을 수 없다. */
@Service
public class LoginMethods {

  public static final List<String> ALL = List.of("email", "kakao", "google", "facebook");
  /** NextAuth 의 provider id → 우리 이름. */
  private static final Map<String, String> BY_PROVIDER_ID =
      Map.of("client-email", "email", "kakao", "kakao", "google", "google", "facebook-client", "facebook");

  private final LoginMethodRepository methods;
  private final ClientAccountRepository accounts;
  private final Clock clock;

  public LoginMethods(LoginMethodRepository methods, ClientAccountRepository accounts, Clock clock) {
    this.methods = methods;
    this.accounts = accounts;
    this.clock = clock;
  }

  /**
   * 로그인에 성공한 방법을 기록한다. 설정에서 끊은 방법이면 false — 그 방법으로는 들어올 수 없다. 모르는
   * 방법(직원 로그인 등)은 기록하지 않고 통과시킨다.
   */
  @Transactional
  public boolean recordLogin(String email, String providerId) {
    String provider = providerId == null ? null : BY_PROVIDER_ID.get(providerId);
    if (provider == null) return true;
    String key = email.trim().toLowerCase();
    LoginMethod m = methods.findById(LoginMethod.idOf(key, provider)).orElse(null);
    if (m == null) {
      methods.save(new LoginMethod(key, provider, clock.instant()));
      return true;
    }
    return m.isLinked();
  }

  public Map<String, Boolean> state(String email) {
    String key = email.trim().toLowerCase();
    Map<String, Boolean> out = new java.util.LinkedHashMap<>();
    for (String p : ALL) out.put(p, false);
    methods.findByEmail(key).forEach(m -> out.put(m.getProvider(), m.isLinked()));
    return out;
  }

  @Transactional
  public void connect(String email, String provider) {
    String key = email.trim().toLowerCase();
    check(provider);
    if ("email".equals(provider)
        && accounts.findById(key).filter(a -> a.getVerifiedAt() != null).isEmpty()) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "이메일 로그인은 가입을 마친 뒤에 쓸 수 있어요. 가입하기에서 비밀번호를 정해 주세요.");
    }
    LoginMethod m = methods.findById(LoginMethod.idOf(key, provider)).orElseGet(() -> new LoginMethod(key, provider, clock.instant()));
    m.setUnlinkedAt(null);
    m.setLinkedAt(clock.instant());
    methods.save(m);
  }

  @Transactional
  public void disconnect(String email, String provider) {
    String key = email.trim().toLowerCase();
    check(provider);
    List<LoginMethod> linked = methods.findByEmail(key).stream().filter(LoginMethod::isLinked).toList();
    LoginMethod target = linked.stream().filter(m -> m.getProvider().equals(provider)).findFirst().orElse(null);
    if (target == null) return;
    if (linked.size() <= 1) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "마지막 로그인 방법은 끊을 수 없어요. 다른 방법을 먼저 연결해 주세요.");
    }
    target.setUnlinkedAt(clock.instant());
    methods.save(target);
  }

  private static void check(String provider) {
    if (!ALL.contains(provider)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "알 수 없는 로그인 방법이에요.");
  }
}
