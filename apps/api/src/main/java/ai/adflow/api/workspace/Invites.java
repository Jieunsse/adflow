package ai.adflow.api.workspace;

import ai.adflow.api.account.Mailer;
import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.security.Role;
import ai.adflow.api.store.brand.BrandProfile;
import ai.adflow.api.store.brand.BrandProfileRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** 고객 초대 만들기·확인·받아들이기 (기능 11, 정책서 5.3). */
@Service
public class Invites {

  public static final Duration TTL = Duration.ofDays(7);
  /** 고객사마다 고객 계정은 3명까지다. 초대 중인 사람도 센다 (정책서 5.3). */
  public static final int MAX_CLIENTS = 3;

  public enum Status { OK, EXPIRED, USED, UNKNOWN }

  public record Lookup(Status status, String brandName, String inviterEmail, String email, String maskedEmail) {}

  private static final SecureRandom RANDOM = new SecureRandom();

  private final InviteRepository invites;
  private final MemberRepository members;
  private final BrandProfileRepository profiles;
  private final BrandConnectionRepository connections;
  private final Mailer mailer;
  private final Clock clock;
  private final String webBase;

  public Invites(
      InviteRepository invites,
      MemberRepository members,
      BrandProfileRepository profiles,
      BrandConnectionRepository connections,
      Mailer mailer,
      Clock clock,
      @Value("${app.web-base-url:http://localhost:3000}") String webBase) {
    this.invites = invites;
    this.members = members;
    this.profiles = profiles;
    this.connections = connections;
    this.mailer = mailer;
    this.clock = clock;
    this.webBase = webBase;
  }

  /** 팀장이나 그 브랜드의 담당 직원이 초대한다. 같은 이메일을 다시 초대하면 앞의 링크는 못 쓴다. */
  @Transactional
  public Invite create(Member me, String rawEmail, String brandId) {
    String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
    if (email.isBlank() || !email.contains("@")) {
      throw bad("이메일 주소를 확인해 주세요.");
    }
    BrandProfile brand =
        profiles
            .findById(brandId == null ? "" : brandId)
            .filter(p -> me.getWorkspaceId().equals(p.getOwnerKey()))
            .orElseThrow(() -> bad("이 워크스페이스의 브랜드만 고를 수 있어요."));
    requireCanInvite(me, brand.getId());

    Instant now = clock.instant();
    Member existing = members.findById(email).filter(m -> !m.isRemoved()).orElse(null);
    if (existing != null) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "이미 AdFlow를 쓰고 있는 이메일이에요. 다른 이메일로 초대해 주세요.");
    }
    long others =
        members.findByWorkspaceIdAndRoleAndBrandProfileIdAndRemovedAtIsNull(me.getWorkspaceId(), Role.CLIENT, brandId).size()
            + invites.findByWorkspaceIdAndBrandProfileIdAndUsedAtIsNullOrderByCreatedAtDesc(me.getWorkspaceId(), brandId).stream()
                .filter(i -> i.isOpen(now) && !i.getEmail().equals(email))
                .count();
    if (others >= MAX_CLIENTS) {
      throw bad("고객사마다 3명까지 등록할 수 있어요. 한 명을 내보내거나 초대를 취소한 뒤 초대해 주세요.");
    }

    invites.findByEmailAndUsedAtIsNull(email).forEach(i -> i.setUsedAt(now));

    byte[] raw = new byte[32];
    RANDOM.nextBytes(raw);
    String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    Invite invite =
        invites.save(new Invite(UUID.randomUUID().toString(), hash(token), email, me.getWorkspaceId(), brandId, me.getEmail(), now, now.plus(TTL)));
    mailer.send(
        email,
        "[AdFlow] " + brand.getName() + " 광고 결과를 함께 보도록 초대받았어요",
        me.getEmail() + "님이 '" + brand.getName() + "' 브랜드의 광고 결과를 함께 보도록 초대했어요.\n"
            + "아래 링크에서 로그인 방법을 고르면 돼요. 링크는 7일 동안 한 번만 쓸 수 있어요.\n\n"
            + webBase + "/invite/" + token
            + "\n\n이 메일은 " + email + " 주소로만 쓸 수 있어요. 모르는 초대라면 무시해 주세요.");
    return invite;
  }

  @Transactional
  public void cancel(Member me, String inviteId) {
    Invite i =
        invites
            .findById(inviteId)
            .filter(x -> x.getWorkspaceId().equals(me.getWorkspaceId()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "초대를 찾지 못했어요."));
    requireCanInvite(me, i.getBrandProfileId());
    i.setUsedAt(clock.instant());
  }

  private void requireCanInvite(Member me, String brandId) {
    boolean manager =
        connections.findById(brandId).filter(c -> me.getEmail().equals(c.getManagerEmail())).isPresent();
    if (me.getRole() != Role.LEAD && !manager) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "이 브랜드의 담당 직원과 팀장만 고객을 초대할 수 있어요.");
    }
  }

  public java.util.List<Invite> openFor(String workspaceId, String brandId) {
    Instant now = clock.instant();
    return invites.findByWorkspaceIdAndBrandProfileIdAndUsedAtIsNullOrderByCreatedAtDesc(workspaceId, brandId).stream()
        .filter(i -> i.isOpen(now))
        .toList();
  }

  /** 초대 화면이 보여 줄 내용. 토큰이 틀려도 같은 모양으로 답한다. */
  public Lookup lookup(String token) {
    Invite i = token == null || token.isBlank() ? null : invites.findByTokenHash(hash(token)).orElse(null);
    if (i == null) return new Lookup(Status.UNKNOWN, null, null, null, null);
    Status status = i.getUsedAt() != null ? Status.USED : i.getExpiresAt().isAfter(clock.instant()) ? Status.OK : Status.EXPIRED;
    String brand = profiles.findById(i.getBrandProfileId()).map(BrandProfile::getName).orElse("브랜드");
    return new Lookup(status, brand, i.getInvitedBy(), status == Status.OK ? i.getEmail() : null, mask(i.getEmail()));
  }

  public boolean hasOpen(String email) {
    Instant now = clock.instant();
    return invites.findByEmailAndUsedAtIsNull(email.trim().toLowerCase()).stream().anyMatch(i -> i.isOpen(now));
  }

  /** 초대받은 이메일로 로그인에 성공하면 고객 구성원이 된다. 초대가 없으면 아무것도 하지 않는다. */
  @Transactional
  public Optional<Member> activate(String rawEmail) {
    String email = rawEmail.trim().toLowerCase();
    if (members.findById(email).filter(m -> !m.isRemoved()).isPresent()) return Optional.empty();
    Instant now = clock.instant();
    return invites.findByEmailAndUsedAtIsNull(email).stream()
        .filter(i -> i.isOpen(now))
        .max(java.util.Comparator.comparing(Invite::getCreatedAt))
        .map(
            i -> {
              i.setUsedAt(now);
              Member m = new Member(email, i.getWorkspaceId(), Role.CLIENT, now);
              m.setBrandProfileId(i.getBrandProfileId());
              return members.save(m);
            });
  }

  /** a***@brand.com — 다른 사람 이메일을 통째로 드러내지 않는다. */
  public static String mask(String email) {
    int at = email.indexOf('@');
    if (at < 1) return "***";
    return email.charAt(0) + "***" + email.substring(at);
  }

  private static String hash(String token) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  private static ResponseStatusException bad(String m) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, m);
  }
}
