/**
 * @deprecated Temporary bridge re-export for Slice 2 (`src/features/phil` and
 * `src/features/programs`) migration; import from `./philChatNdjsonStream` instead.
 */
export {
  DEFAULT_PHIL_STREAM_CHUNK_IDLE_TIMEOUT_MS as DEFAULT_PHIL_V3_STREAM_CHUNK_IDLE_TIMEOUT_MS,
  PhilStreamError as PhilV3StreamError,
  fetchPhilChatNdjsonStream as fetchPhilV3ChatNdjsonStream,
  type PhilBlockFrame as PhilV3BlockFrame,
  type PhilChatNdjsonParams as PhilV3ChatNdjsonParams,
  type PhilStreamFailureStage as PhilV3StreamFailureStage,
} from './philChatNdjsonStream';
