package ai.adflow.api.tournament;

import ai.adflow.api.meta.MetaGraphClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * Meta 광고 계정의 상태와 결제 수단 (정책서 11.1 의 3·4번). 읽지 못하면 막지 않는다 — Meta 가 잠깐 느리다고
 * 게재 요청을 못 하게 하면 안 된다. 진짜 문제는 Meta 에 올릴 때 한 번 더 걸린다.
 */
@Component
public class AdAccountReader {

  private static final Logger log = LoggerFactory.getLogger(AdAccountReader.class);

  /** active: 계정이 정상, hasPayment: 결제 수단이 있음. 못 읽으면 둘 다 true. */
  public record Status(boolean active, boolean hasPayment) {
    static final Status UNKNOWN = new Status(true, true);
  }

  private final MetaGraphClient graph;
  private final boolean enabled;

  public AdAccountReader(MetaGraphClient graph, @Value("${app.launch.check-account:true}") boolean enabled) {
    this.graph = graph;
    this.enabled = enabled;
  }

  public Status read(String adAccountId, String token) {
    if (!enabled || adAccountId == null || token == null || token.isBlank()) return Status.UNKNOWN;
    try {
      JsonNode a =
          graph.get("/" + adAccountId + "?fields=account_status,funding_source_details&access_token=" + token);
      boolean active = a.path("account_status").asInt(1) == 1;
      // shortcut: 필드가 아예 없으면(권한 부족일 수 있다) 있는 것으로 본다. 실 계정으로 확인한 뒤 엄격하게 바꾼다.
      boolean payment = !a.has("funding_source_details") || !a.get("funding_source_details").isNull();
      return new Status(active, payment);
    } catch (RuntimeException e) {
      log.warn("광고 계정 상태를 읽지 못했어요: {}", e.getMessage());
      return Status.UNKNOWN;
    }
  }
}
