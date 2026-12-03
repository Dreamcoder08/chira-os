export interface TenantEvent {
  type:
    | 'inspection.submitted'
    | 'inspection.reviewed'
    | 'follow_up.updated'
    | 'parcel.updated'
    | 'consent.recorded';
  entityId: string;
  at: string;
}

type Listener = (event: TenantEvent) => void;

export class TenantEventBus {
  private readonly channels = new Map<string, Set<Listener>>();

  subscribe(associationId: string, listener: Listener): () => void {
    let listeners = this.channels.get(associationId);
    if (!listeners) {
      listeners = new Set();
      this.channels.set(associationId, listeners);
    }
    listeners.add(listener);
    return () => {
      const set = this.channels.get(associationId);
      if (!set) return;
      set.delete(listener);
      if (set.size === 0) this.channels.delete(associationId);
    };
  }

  publish(associationId: string, event: TenantEvent): void {
    const listeners = this.channels.get(associationId);
    if (!listeners) return;
    for (const listener of listeners) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber write failures so one dropped client never breaks others.
      }
    }
  }

  subscriberCount(associationId: string): number {
    return this.channels.get(associationId)?.size ?? 0;
  }
}
