package ai.adflow.api.account;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 고객이 쓸 수 있는 로그인 방법 한 가지 (정책서 3.1). 한 번 로그인에 쓰면 저절로 생기고, 설정에서 끊으면
 * unlinkedAt 이 찍혀 그 방법으로는 들어올 수 없다. 이메일이 같으면 같은 계정이라는 규칙은 Member 가 지킨다.
 */
@Entity
@Table(name = "login_methods")
public class LoginMethod {

  @Id private String id;

  @Column(nullable = false)
  private String email;

  /** email · kakao · google · facebook */
  @Column(nullable = false)
  private String provider;

  @Column(name = "linked_at", nullable = false)
  private Instant linkedAt;

  @Column(name = "unlinked_at")
  private Instant unlinkedAt;

  protected LoginMethod() {}

  public LoginMethod(String email, String provider, Instant linkedAt) {
    this.id = idOf(email, provider);
    this.email = email;
    this.provider = provider;
    this.linkedAt = linkedAt;
  }

  public static String idOf(String email, String provider) { return email + "|" + provider; }

  public String getEmail() { return email; }
  public String getProvider() { return provider; }
  public Instant getLinkedAt() { return linkedAt; }
  public void setLinkedAt(Instant v) { this.linkedAt = v; }
  public Instant getUnlinkedAt() { return unlinkedAt; }
  public void setUnlinkedAt(Instant v) { this.unlinkedAt = v; }
  public boolean isLinked() { return unlinkedAt == null; }
}
