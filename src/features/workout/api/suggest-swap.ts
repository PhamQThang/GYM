import { supabase } from '../../../shared/api/supabase';
import {
  readSwapResult,
  type SwapRequest
} from '../../../../supabase/functions/_shared/workout-swap';

export async function suggestSwap(request: SwapRequest, signal: AbortSignal) {
  const { data, error, response } = await supabase.functions.invoke<unknown>(
    'suggest-workout-swap',
    {
      body: request,
      signal
    }
  );
  if (error) {
    const status = response?.status ?? error.context?.status;
    if (status === 429)
      return {
        error: 'Đã hết lượt hôm nay. Bạn vẫn có thể đổi bài thủ công.'
      } as const;
    if (status === 401)
      return {
        error: 'Phiên đăng nhập đã hết hạn. Bạn vẫn có thể đổi bài thủ công.'
      } as const;
    throw Error('Swap unavailable');
  }
  const change = readSwapResult(data, request);
  if (change === undefined) throw Error('Invalid suggestion');
  if (!change)
    return {
      error:
        'Chưa tìm thấy bài phù hợp. Hãy thử ưu tiên khác hoặc đổi thủ công.'
    } as const;
  return { result: { version: 1, change } } as const;
}
