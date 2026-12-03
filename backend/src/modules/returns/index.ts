/**
 * Public API of the `returns` module.
 *
 * Only the Nest module class is exported. The query and write services stay
 * private so returns can only be read or changed through the
 * capability-guarded controller.
 */
export { ReturnsModule } from './returns.module';
