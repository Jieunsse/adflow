package ai.adflow.api.history;

import ai.adflow.api.client.Client;
import ai.adflow.api.internal.cron.CronRun;
import ai.adflow.api.internal.cron.CronRunRepository;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 계약하지 않은 고객사의 진단용 광고 데이터를 가져온 지 30일 뒤에 지운다 (정책서 27절, 기능 14 진단 탭).
 * 계약했거나(계약·재계약 대기) 브랜드가 만들어진 고객사는 지우지 않는다. 진단서 파일은 직원이 쓴 문서라 남긴다.
 */
@Component
public class DiagnosisCleanup {

  private static final Logger log = LoggerFactory.getLogger(DiagnosisCleanup.class);
  static final String JOB = "diagnosis-cleanup";
  static final Duration KEEP = Duration.ofDays(30);

  private final HistoryImportRepository imports;
  private final PastAdRepository ads;
  private final CronRunRepository cronRuns;
  private final EntityManager em;
  private final TransactionTemplate tx;
  private final Clock clock;

  public DiagnosisCleanup(
      HistoryImportRepository imports,
      PastAdRepository ads,
      CronRunRepository cronRuns,
      EntityManager em,
      TransactionTemplate tx,
      Clock clock) {
    this.imports = imports;
    this.ads = ads;
    this.cronRuns = cronRuns;
    this.em = em;
    this.tx = tx;
    this.clock = clock;
  }

  @Scheduled(cron = "0 30 3 * * *", zone = "Asia/Seoul")
  public void scheduled() {
    try {
      runOnce();
    } catch (RuntimeException e) {
      log.warn("진단 데이터를 정리하지 못했어요: {}", e.getMessage());
    }
  }

  /** 지운 고객사 수를 돌려준다. */
  public int runOnce() {
    String startedAt = clock.instant().toString();
    List<String> errors = new ArrayList<>();
    int deleted = 0;
    String cutoff = clock.instant().minus(KEEP).toString();
    List<HistoryImport> old = imports.findByScopeTypeAndStartedAtBefore(HistoryImport.CLIENT, cutoff);
    for (String clientId : old.stream().map(HistoryImport::getScopeId).distinct().toList()) {
      try {
        // 다시 가져온 고객사는 가장 최근 가져오기부터 30일을 센다.
        if (imports.findFirstByScopeTypeAndScopeIdOrderByStartedAtDesc(HistoryImport.CLIENT, clientId)
            .map(i -> i.getStartedAt().compareTo(cutoff) >= 0)
            .orElse(false)) continue;
        Client c = em.find(Client.class, clientId);
        if (c != null && contracted(c)) continue;
        tx.executeWithoutResult(
            s -> {
              ads.deleteByScopeTypeAndScopeId(HistoryImport.CLIENT, clientId);
              imports.deleteByScopeTypeAndScopeId(HistoryImport.CLIENT, clientId);
            });
        deleted += 1;
      } catch (RuntimeException e) {
        errors.add(clientId + ": " + e.getMessage());
      }
    }

    CronRun run = new CronRun();
    run.setJob(JOB);
    run.setOk(errors.isEmpty());
    run.setScanned(old.size());
    run.setSettled(deleted);
    run.setErrors(errors);
    run.setStartedAt(startedAt);
    run.setFinishedAt(clock.instant().toString());
    cronRuns.save(run);
    return deleted;
  }

  static boolean contracted(Client c) {
    return c.getBrandProfileId() != null || Client.CONTRACT.equals(c.getStage()) || Client.RENEWAL.equals(c.getStage());
  }
}
