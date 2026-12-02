/**
 * Public API of the `logistics` module.
 *
 * Only the Nest module class is exported. The query service stays private so
 * shipments can only be read through the capability-guarded controller.
 */
export { LogisticsModule } from './logistics.module';
