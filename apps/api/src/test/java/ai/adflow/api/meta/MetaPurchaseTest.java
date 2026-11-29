package ai.adflow.api.meta;

import static org.assertj.core.api.Assertions.assertThat;

import ai.adflow.api.tournament.engine.AdKpi;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 구매 수와 구매 금액을 인사이트 응답에서 읽는다 (정책서 8.2, 참고 값). */
class MetaPurchaseTest {

  @Test
  void 구매_수와_금액을_읽고_없으면_0이다() {
    JsonNode rows =
        new ObjectMapper()
            .readTree(
                "[{\"ad_id\":\"a1\",\"impressions\":\"1000\",\"clicks\":\"20\",\"ctr\":\"2\",\"spend\":\"5000\","
                    + "\"actions\":[{\"action_type\":\"link_click\",\"value\":\"20\"},{\"action_type\":\"purchase\",\"value\":\"3\"}],"
                    + "\"action_values\":[{\"action_type\":\"purchase\",\"value\":\"45000.4\"}]},"
                    + "{\"ad_id\":\"a2\",\"impressions\":\"900\",\"clicks\":\"10\",\"ctr\":\"1\",\"spend\":\"4000\"}]");
    AdKpi a = MetaInsightsClient.row(rows, "a1");
    assertThat(a.purchases()).isEqualTo(3);
    assertThat(a.purchaseValue()).isEqualTo(45000.0);
    AdKpi b = MetaInsightsClient.row(rows, "a2");
    assertThat(b.purchases()).isZero();
    assertThat(b.purchaseValue()).isZero();
  }
}
