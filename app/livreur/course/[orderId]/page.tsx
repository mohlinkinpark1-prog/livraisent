import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { OrderChat } from '@/components/chat/OrderChat'
import { CourseStops } from '@/components/driver/CourseStops'
import { DriverCourse } from '@/components/driver/DriverCourse'
import { ReportForm } from '@/components/reports/ReportForm'
import { requireRole } from '@/lib/auth/require-role'
import { getOrderPlace } from '@/lib/orders/attach-place'
import { getCurrentCourses, getDriverCourse } from '@/lib/queries/courses'
import { getMyDriver } from '@/lib/queries/driver'
import { chatOpen, getOrderMessages } from '@/lib/queries/messages'
import { getMyRating, getUserCards } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

type Props = { params: Promise<{ orderId: string }> }

async function CourseContent({ params }: Props) {
  const { orderId } = await params
  const profile = await requireRole('livreur', `/livreur/course/${orderId}`)
  const supabase = await createServerSupabase()
  const [driver, course] = await Promise.all([getMyDriver(supabase, profile.id), getDriverCourse(supabase, orderId, profile.id)])
  if (!driver || !course) notFound()
  const open = chatOpen({ status: course.status, driver_id: profile.id })
  const [cards, myRating, messages, place, current] = await Promise.all([
    getUserCards(supabase, [course.customer_id]),
    course.status === 'delivered' ? getMyRating(supabase, course.id, profile.id) : Promise.resolve(null),
    open ? getOrderMessages(supabase, course.id) : Promise.resolve(null),
    // Repère et photo de la porte : la base les cache dès que la course est finie
    getOrderPlace(supabase, course.id),
    getCurrentCourses(supabase, profile.id),
  ])

  const position = driver.current_lat !== null && driver.current_lng !== null ? { lat: driver.current_lat, lng: driver.current_lng, accuracy: driver.accuracy_m ?? undefined } : null
  return (
    <>
      {current.some((c) => c.id !== course.id) && <CourseStops courses={current} position={position} currentId={course.id} t={await getT()} />}
      <DriverCourse course={course} driverId={profile.id} vehicle={driver.vehicle_type} initialPosition={position} customer={cards[course.customer_id]} myRating={myRating} place={place} />
      {messages && <OrderChat orderId={course.id} userId={profile.id} role="driver" initialMessages={messages} />}
      <ReportForm orderId={course.id} />
    </>
  )
}

export default async function CoursePage(props: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement de la course…')}</p>}>
        <CourseContent {...props} />
      </Suspense>
    </main>
  )
}
