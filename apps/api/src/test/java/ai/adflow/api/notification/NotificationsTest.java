package ai.adflow.api.notification;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalTime;
import org.junit.jupiter.api.Test;

class NotificationsTest {

  @Test
  void 밤_9시부터_아침_8시_전까지는_이메일을_모은다() {
    assertTrue(Notifications.quiet(LocalTime.of(21, 0)));
    assertTrue(Notifications.quiet(LocalTime.of(2, 30)));
    assertFalse(Notifications.quiet(LocalTime.of(8, 0)));
    assertFalse(Notifications.quiet(LocalTime.of(20, 59)));
  }
}
