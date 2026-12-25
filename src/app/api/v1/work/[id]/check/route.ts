import { handleCheck } from '@/lib/work/check-handler'

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  return handleCheck(req, context)
}
