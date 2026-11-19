package ai.adflow.api.plan;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ai.adflow.api.learning.Learning;
import java.util.List;
import org.junit.jupiter.api.Test;

class PlanSummariesTest {

  private static Learning learning(String result, String axis, String product, double a, double b) {
    Learning l = new Learning();
    l.setResult(result);
    l.setAxis(axis);
    l.setProductName(product);
    l.setCtrA(a);
    l.setCtrB(b);
    return l;
  }

  @Test
  void 이긴_배운_것마다_다음_요소_묶음을_만들고_같은_것은_합친다() {
    List<PlanSummaries.DraftBundle> out =
        PlanSummaries.draft(
            List.of(
                learning("challenger_won", "headline", "세럼", 1.0, 2.0),
                learning("challenger_won", "headline", "세럼", 1.0, 1.5),
                learning("no_difference", "headline", "크림", 1.0, 1.0)));
    assertEquals(1, out.size());
    assertEquals("카피", out.get(0).axes());
    assertEquals("세럼", out.get(0).product());
  }

  @Test
  void 차이는_클릭률_차의_절댓값이다() {
    assertTrue(PlanSummaries.gap(learning("challenger_won", "headline", "x", 1.0, 3.0))
        > PlanSummaries.gap(learning("champion_won", "headline", "x", 2.0, 1.5)));
  }
}
