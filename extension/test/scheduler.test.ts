import { Scheduler } from '../src/scheduler';

describe('Scheduler', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('fires callback at each interval', () => {
    const cb = jest.fn();
    const s = new Scheduler(2000, cb);
    s.start();
    jest.advanceTimersByTime(6000);
    expect(cb).toHaveBeenCalledTimes(3);
    s.stop();
  });

  it('stops after stop()', () => {
    const cb = jest.fn();
    const s = new Scheduler(2000, cb);
    s.start();
    jest.advanceTimersByTime(2500);
    s.stop();
    jest.advanceTimersByTime(4000);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('triggerNow() fires immediately', () => {
    const cb = jest.fn();
    const s = new Scheduler(60000, cb);
    s.triggerNow();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('restarting resets the interval', () => {
    const cb = jest.fn();
    const s = new Scheduler(2000, cb);
    s.start();
    jest.advanceTimersByTime(1000);
    s.start();
    jest.advanceTimersByTime(2000);
    expect(cb).toHaveBeenCalledTimes(1);
    s.stop();
  });
});
