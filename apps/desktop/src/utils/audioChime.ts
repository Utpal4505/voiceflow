/**
 * Audio earcons disabled per user specification.
 * Methods are retained as no-ops for API compatibility.
 */
class NoopChimePlayer {
  public playWakeChime(): void {}
  public playStartChime(): void {}
  public playSuccessChime(): void {}
  public playCancelChime(): void {}
}

export const audioChime = new NoopChimePlayer();
