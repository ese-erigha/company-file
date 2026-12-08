import { Container } from '@cloudflare/containers'

export class IngestContainer extends Container<Record<string, unknown>> {
  defaultPort = 8080
  sleepAfter = '10m'
}
