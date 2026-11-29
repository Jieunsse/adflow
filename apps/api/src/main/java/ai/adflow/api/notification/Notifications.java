package ai.adflow.api.notification;

import ai.adflow.api.account.Mailer;
import ai.adflow.api.security.Role;
import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.tournament.TournamentRepository;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.MemberRepository;
import java.time.Clock;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/** 앱 알림 보내기 (정책서 17.1). 실패해도 본래 일(승인·판정)을 깨지 않도록 부르는 쪽이 감싼다. */
@Service
public class Notifications {

  private static final int NAME_LIMIT = 40;
  private static final int REASON_LIMIT = 80;

  private static final Logger log = LoggerFactory.getLogger(Notifications.class);
  private static final ZoneId KST = ZoneId.of("Asia/Seoul");

  /** 앱 알림에 더해 이메일도 가는 종류 (정책서 17.1 길에 "이메일"이 있는 것). */
  static final Set<String> EMAIL_KINDS = Set.of("launch-request", "launch-failed", "auto-stop", "plan-requested");

  private final NotificationRepository repository;
  private final MemberRepository members;
  private final BrandProfileRepository profiles;
  private final TournamentRepository tournaments;
  private final Mailer mailer;
  private final String webBase;
  private final Clock clock;

  public Notifications(
      NotificationRepository repository,
      MemberRepository members,
      BrandProfileRepository profiles,
      TournamentRepository tournaments,
      Mailer mailer,
      @Value("${app.web-base-url:http://localhost:3000}") String webBase,
      Clock clock) {
    this.repository = repository;
    this.members = members;
    this.profiles = profiles;
    this.tournaments = tournaments;
    this.mailer = mailer;
    this.webBase = webBase;
    this.clock = clock;
  }

  /** 브랜드는 링크(/ab-tests/{id})에서 찾는다. 링크로 알 수 없으면 브랜드 이름 없이 저장한다. */
  public void send(
      Collection<String> recipients, String workspaceId, String kind, String message, String link, String dedupeKey) {
    send(recipients, workspaceId, kind, message, link, dedupeKey, brandOf(link));
  }

  public void send(
      Collection<String> recipients, String workspaceId, String kind, String message, String link, String dedupeKey,
      String brandProfileId) {
    String brandName = brandName(workspaceId, brandProfileId);
    Set<String> unique = new LinkedHashSet<>();
    recipients.stream().filter(r -> r != null && !r.isBlank()).map(r -> r.trim().toLowerCase()).forEach(unique::add);
    for (String to : unique) {
      if (repository.existsByRecipientEmailAndDedupeKey(to, dedupeKey)) continue;
      Notification n =
          new Notification(UUID.randomUUID().toString(), to, workspaceId, kind, message, link, dedupeKey, clock.instant());
      n.setBrandName(brandName);
      if (EMAIL_KINDS.contains(kind)) {
        if (quiet(LocalTime.now(clock.withZone(KST)))) {
          n.setEmailPending(true);
        } else {
          mail(to, subject(n), body(n));
        }
      }
      repository.save(n);
    }
  }

  /** 밤 9시~아침 8시에 모인 이메일을 아침 8시에 사람마다 한 통으로 보낸다 (정책서 17.2). */
  @Scheduled(cron = "0 0 8 * * *", zone = "Asia/Seoul")
  public void flushQuietMail() {
    Map<String, List<Notification>> byPerson = new TreeMap<>();
    for (Notification n : repository.findByEmailPendingTrue()) {
      byPerson.computeIfAbsent(n.getRecipientEmail(), k -> new java.util.ArrayList<>()).add(n);
    }
    byPerson.forEach(
        (to, list) -> {
          String text = String.join("\n\n", list.stream().map(this::body).toList());
          // shortcut: 보내기가 실패해도 보낸 것으로 친다. 다시 보내기는 메일 발송 규칙(3차)과 함께 만든다.
          mail(to, list.size() == 1 ? subject(list.get(0)) : "[AdFlow] 밤사이 알림 " + list.size() + "건", text);
          list.forEach(n -> n.setEmailPending(false));
          repository.saveAll(list);
        });
  }

  static boolean quiet(LocalTime t) {
    return !t.isBefore(LocalTime.of(21, 0)) || t.isBefore(LocalTime.of(8, 0));
  }

  private void mail(String to, String subject, String text) {
    try {
      mailer.send(to, subject, text);
    } catch (RuntimeException e) {
      log.warn("알림 메일을 보내지 못했어요: {} — {}", to, e.getMessage());
    }
  }

  private String subject(Notification n) {
    return "[AdFlow] " + (n.getBrandName() == null ? "" : "[" + n.getBrandName() + "] ") + cut(n.getMessage(), 40);
  }

  private String body(Notification n) {
    return (n.getBrandName() == null ? "" : n.getBrandName() + "\n") + n.getMessage()
        + (n.getLink() == null ? "" : "\n" + webBase + n.getLink());
  }

  private String brandOf(String link) {
    if (link == null) return null;
    String[] p = link.split("/");
    if (p.length >= 3 && "ab-tests".equals(p[1])) {
      return tournaments.findById(p[2]).map(t -> t.getBrandProfileId()).orElse(null);
    }
    if (p.length >= 3 && "plans".equals(p[1])) return p[2];
    return null;
  }

  private String brandName(String workspaceId, String brandProfileId) {
    if (brandProfileId == null) return null;
    return profiles
        .findById(brandProfileId)
        .filter(b -> workspaceId.equals(b.getOwnerKey()))
        .map(b -> b.getName() == null ? null : name(b.getName()))
        .orElse(null);
  }

  /** 승인할 수 있는 사람 — 팀장과 팀원·게재 (17.1 "승인 요청"). */
  public List<String> approvers(String workspaceId) {
    return members.findByWorkspaceIdAndRemovedAtIsNullOrderByJoinedAtAsc(workspaceId).stream()
        .filter(m -> m.getRole() == Role.LEAD || m.getRole() == Role.MEMBER_PUBLISH)
        .map(Member::getEmail)
        .toList();
  }

  public List<String> leads(String workspaceId) {
    return members.findByWorkspaceIdAndRemovedAtIsNullOrderByJoinedAtAsc(workspaceId).stream()
        .filter(m -> m.getRole() == Role.LEAD)
        .map(Member::getEmail)
        .toList();
  }

  /** 알림 속 광고 이름은 40자, 이유는 80자에서 자른다 (17.2). */
  public static String name(String s) {
    return cut(s, NAME_LIMIT);
  }

  public static String reason(String s) {
    return cut(s, REASON_LIMIT);
  }

  private static String cut(String s, int max) {
    if (s == null) return "";
    return s.length() <= max ? s : s.substring(0, max) + "…";
  }
}
