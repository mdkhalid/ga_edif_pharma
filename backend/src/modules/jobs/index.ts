/**
 * Public API of the `jobs` module.
 *
 * Only the Nest module class is exported. The query service stays private so
 * the queue can only be read through the capability-guarded controller.
 */
export { JobsModule } from './jobs.module';
