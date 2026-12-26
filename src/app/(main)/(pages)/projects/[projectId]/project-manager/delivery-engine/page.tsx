/**
 * Delivery forecast: when the work will really be done, what it will cost,
 * and which change protects the date and the margin best.
 */
import { DeliveryWorkspace } from './_components/delivery-workspace'

type Props = {
  params: { projectId: string }
}

export default function DeliveryEnginePage({ params }: Props) {
  return <DeliveryWorkspace projectId={params.projectId} />
}
