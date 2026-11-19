package ai.adflow.api.history;

import ai.adflow.api.store.OwnerScopedRepository;
import java.util.List;
import java.util.Optional;

interface PastAdRepository extends OwnerScopedRepository<PastAd> {
  List<PastAd> findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(String scopeType, String scopeId, String ownerKey);

  long deleteByScopeTypeAndScopeId(String scopeType, String scopeId);
}

interface HistoryImportRepository extends OwnerScopedRepository<HistoryImport> {
  Optional<HistoryImport> findFirstByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(
      String scopeType, String scopeId, String ownerKey);

  Optional<HistoryImport> findFirstByScopeTypeAndScopeIdOrderByStartedAtDesc(String scopeType, String scopeId);

  List<HistoryImport> findByScopeTypeAndStartedAtBefore(String scopeType, String startedAtBefore);

  long deleteByScopeTypeAndScopeId(String scopeType, String scopeId);
}

interface DiagnosisFileRepository extends OwnerScopedRepository<DiagnosisFile> {
  List<DiagnosisFile> findByClientIdAndOwnerKeyOrderByUploadedAtDesc(String clientId, String ownerKey);
}
