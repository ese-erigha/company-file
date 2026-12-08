declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    ctx: DurableObjectState
    env: Env
    constructor(ctx: DurableObjectState, env: Env)
  }

  export interface DurableObjectState {
    storage: {
      get<T>(key: string): Promise<T | undefined>
      put<T>(key: string, value: T): Promise<void>
    }
  }

  export type WorkflowEvent<Params> = {
    payload: Params
    instanceId: string
  }

  export type WorkflowStepConfig = {
    retries?: {
      limit: number
      delay: number | string
      backoff?: 'constant' | 'linear' | 'exponential'
    }
    timeout?: number | string
  }

  export interface WorkflowStep {
    do<T>(name: string, callback: () => Promise<T>): Promise<T>
    do<T>(name: string, config: WorkflowStepConfig, callback: () => Promise<T>): Promise<T>
    sleep(name: string, duration: string): Promise<void>
  }

  export class WorkflowEntrypoint<Env = unknown, Params = unknown> {
    env: Env
    constructor(ctx: unknown, env: Env)
  }
}
