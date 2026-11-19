package ai.adflow.api.plan;

import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.notification.Notifications;
import ai.adflow.api.security.Role;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.MemberRepository;
import ai.adflow.api.workspace.WorkspaceRepository;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 매월 첫 영업일 오전, 승인된 계획이 없는 대행 브랜드의 담당 직원과 팀장에게 알린다 (정책서 17.1 "월간 계획 없음"). */
@Component
public class PlanReminders {

  private static final Logger log = LoggerFactory.getLogger(PlanReminders.class);
  private static final ZoneId KST = ZoneId.of("Asia/Seoul");

  private final WorkspaceRepository workspaces;
  private final MemberRepository members;
  private final MonthlyPlanRepository plans;
  private final BrandConnectionRepository connections;
  private final Notifications notifications;
  private final Clock clock;

  public PlanReminders(
      WorkspaceRepository workspaces, MemberRepository members, MonthlyPlanRepository plans,
      BrandConnectionRepository connections, Notifications notifications, Clock clock) {
    this.workspaces = workspaces;
    this.members = members;
    this.plans = plans;
    this.connections = connections;
    this.notifications = notifications;
    this.clock = clock;
  }

  /** shortcut: 월~금만 영업일로 본다. 공휴일은 모른다 — 공휴일 표가 생기면 여기서 건너뛴다. */
  public static LocalDate firstBusinessDay(YearMonth month) {
    LocalDate d = month.atDay(1);
    while (d.getDayOfWeek() == DayOfWeek.SATURDAY || d.getDayOfWeek() == DayOfWeek.SUNDAY) d = d.plusDays(1);
    return d;
  }

  @Scheduled(cron = "0 0 9 * * MON-FRI", zone = "Asia/Seoul")
  public void scheduled() {
    try {
      runOnce();
    } catch (RuntimeException e) {
      log.warn("월간 계획 없음 알림을 돌리지 못했어요: {}", e.getMessage());
    }
  }

  public void runOnce() {
    LocalDate today = LocalDate.now(clock.withZone(KST));
    YearMonth month = YearMonth.from(today);
    if (!today.equals(firstBusinessDay(month))) return;
    workspaces.findAll().forEach(w -> remind(w.getId(), month));
  }

  private void remind(String ws, YearMonth month) {
    members.findByWorkspaceIdAndRemovedAtIsNullOrderByJoinedAtAsc(ws).stream()
        .filter(m -> m.getRole() == Role.CLIENT && m.getBrandProfileId() != null)
        .map(Member::getBrandProfileId)
        .distinct()
        .filter(b -> plans.findById(MonthlyPlanRepository.idOf(b, month.toString()))
            .filter(p -> MonthlyPlan.APPROVED.equals(p.getStatus())).isEmpty())
        .forEach(b -> {
          List<String> to = new ArrayList<>(notifications.leads(ws));
          connections.findById(b).map(c -> c.getManagerEmail()).ifPresent(to::add);
          notifications.send(
              to, ws, "plan-missing", month + " 광고 계획이 아직 승인되지 않았어요. 계획을 만들어 고객에게 요청해 주세요.",
              "/plans/" + b + "/" + month, "plan-missing:" + b + ":" + month);
        });
  }
}
