package ai.adflow.api.history;

import java.util.List;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/** 과거 기록 화면 하나가 받는 묶음 — 가져오기 상태, 광고 목록, 가설 후보 (화면 9-1). */
public record HistoryView(HistoryImport lastImport, List<PastAd> ads, List<HypothesisSuggester.Candidate> candidates) {

  static HistoryView of(HistoryImport last, List<PastAd> ads, ObjectMapper json) {
    List<HypothesisSuggester.Candidate> candidates = List.of();
    if (last != null && last.getCandidates() != null && HistoryImport.DONE.equals(last.getStatus())) {
      candidates = json.readValue(last.getCandidates(), new TypeReference<List<HypothesisSuggester.Candidate>>() {});
    }
    return new HistoryView(last, ads, candidates);
  }
}
