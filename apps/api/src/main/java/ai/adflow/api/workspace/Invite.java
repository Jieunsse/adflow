package ai.adflow.api.workspace;

import ai.adflow.api.security.Role;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 고객 초대 한 건 (기능 11, 정책서 5.3). 링크는 7일 동안 한 번만 쓴다. 원래 토큰은 메일에만 있고 여기에는
 * 해시만 둔다 — DB 가 새도 링크를 만들 수 없다.
 *
 * <p>구성원(Member)은 초대한 이메일로 로그인에 성공하는 순간 만든다. 그 전까지는 이 행만 있어서, 만료된 초대가
 * 구성원 자리를 계속 잡지 않는다.
 */
@Entity
@Table(name = "invites")
public class Invite {

  @Id private String id;

  @Column(name = "token_hash", nullable = false, unique = true)
  private String tokenHash;

  @Column(nullable = false)
  private String email;

  @Column(name = "workspace_id", nullable = false)
  private String workspaceId;

  @Column(name = "brand_profile_id", nullable = false)
  private String brandProfileId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private Role role;

  @Column(name = "invited_by", nullable = false)
  private String invitedBy;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "expires_at", nullable = false)
  private Instant expiresAt;

  @Column(name = "used_at")
  private Instant usedAt;

  protected Invite() {}

  public Invite(
      String id, String tokenHash, String email, String workspaceId, String brandProfileId,
      String invitedBy, Instant createdAt, Instant expiresAt) {
    this.id = id;
    this.tokenHash = tokenHash;
    this.email = email;
    this.workspaceId = workspaceId;
    this.brandProfileId = brandProfileId;
    this.role = Role.CLIENT;
    this.invitedBy = invitedBy;
    this.createdAt = createdAt;
    this.expiresAt = expiresAt;
  }

  public boolean isOpen(Instant now) { return usedAt == null && expiresAt.isAfter(now); }

  public String getId() { return id; }
  public String getTokenHash() { return tokenHash; }
  public String getEmail() { return email; }
  public String getWorkspaceId() { return workspaceId; }
  public String getBrandProfileId() { return brandProfileId; }
  public Role getRole() { return role; }
  public String getInvitedBy() { return invitedBy; }
  public Instant getCreatedAt() { return createdAt; }
  public Instant getExpiresAt() { return expiresAt; }
  public Instant getUsedAt() { return usedAt; }
  public void setUsedAt(Instant v) { this.usedAt = v; }
  public void setExpiresAt(Instant v) { this.expiresAt = v; }
}
