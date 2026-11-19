package ai.adflow.api.client;

import ai.adflow.api.internal.cron.CronRun;
import ai.adflow.api.internal.cron.CronRunRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 매일 새벽 고객사 연락처·메모 정리 (정책서 27절, 법·행정 문서 6절). 계약하지 않은 고객사는 마지막 연락 후 1년,
 * 계약이 끝난 고객사는 종료 후 1년이 지나면 연락처와 상담 메모를 지운다. 이름·업종·단계는 영업 통계를 위해 남긴다.
 *
 * <p>진단용으로 가져온 광고 데이터를 30일 뒤 지우는 일은 history/DiagnosisCleanup 이 한다. 여기서는 하지 않는다.
 */
@Component
public class ClientRetention {

  static final String JOB = "client-retention";
  private static final Logger log = LoggerFactory.getLogger(ClientRetention.class);

  private final ClientRepository clients;
  private final ClientMemoRepository memos;
  private final CronRunRepository cronRuns;
  private final Clock clock;

  public ClientRetention(
      ClientRepository clients, ClientMemoRepository memos, CronRunRepository cronRuns, Clock clock) {
    this.clients = clients;
    this.memos = memos;
    this.cronRuns = cronRuns;
    this.clock = clock;
  }

  @Scheduled(cron = "0 30 3 * * *", zone = "Asia/Seoul")
  public void scheduled() {
    runOnce();
  }

  /** 지운 고객사 수를 돌려준다. 한 곳이 실패해도 나머지는 계속하고, 결과는 작업 기록에 남긴다. */
  public int runOnce() {
    String startedAt = clock.instant().toString();
    LocalDate today = LocalDate.now(clock.withZone(Billing.KST));
    List<String> errors = new ArrayList<>();
    int scanned = 0;
    int purged = 0;
    for (Client c : clients.findAll()) {
      scanned++;
      try {
        List<ClientMemo> mine = memos.findByClientIdAndWorkspaceIdOrderByCreatedAtAsc(c.getId(), c.getOwnerKey());
        if (c.getContact() == null && mine.isEmpty()) continue;
        Instant lastMemo = mine.isEmpty() ? null : Instant.parse(mine.get(mine.size() - 1).getCreatedAt());
        if (!expired(c, lastMemo, today)) continue;
        c.setContact(null);
        clients.save(c);
        memos.deleteAll(mine);
        purged++;
      } catch (RuntimeException e) {
        errors.add(c.getId() + ": " + e.getMessage());
      }
    }
    if (purged > 0 || !errors.isEmpty()) log.info("고객사 보관 기간 정리 — 스캔 {} · 정리 {} · 오류 {}", scanned, purged, errors.size());
    CronRun run = new CronRun();
    run.setJob(JOB);
    run.setOk(errors.isEmpty());
    run.setScanned(scanned);
    run.setSettled(purged);
    run.setErrors(errors);
    run.setStartedAt(startedAt);
    run.setFinishedAt(clock.instant().toString());
    cronRuns.save(run);
    return purged;
  }

  /** 계약한 적 없으면 마지막 연락(메모, 없으면 마지막 수정) 후 1년, 계약이 끝났으면 종료 후 1년. */
  static boolean expired(Client c, Instant lastMemo, LocalDate today) {
    LocalDate base;
    if (Client.ENDED.equals(c.getStage()) && c.getContractStart() != null) {
      String end = c.getCancelDate() != null ? c.getCancelDate() : c.getContractEnd();
      if (end == null) return false;
      base = LocalDate.parse(end);
    } else if (c.getContractStart() == null && c.getBrandProfileId() == null) {
      Instant last = lastMemo != null && lastMemo.isAfter(c.getUpdatedAt()) ? lastMemo : c.getUpdatedAt();
      base = last.atZone(Billing.KST).toLocalDate();
    } else {
      return false;
    }
    return base.plusYears(1).isBefore(today);
  }
}
