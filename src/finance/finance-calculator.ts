export type FinancialReservation = {
  startsAt: Date;
  endsAt: Date;
  paymentMethod: 'CASH' | 'FREE_TRAINING';
  priceCents: number;
  trainer: { trainerRateCents: number | null } | null;
  participants: {
    creditUsed: boolean;
    creditMinutes: number;
    clientHourlyRateCents: number | null;
  }[];
};

export function calculateTrainerPayCents(
  reservations: Pick<FinancialReservation, 'startsAt' | 'endsAt'>[],
  hourlyRateCents: number,
) {
  return reservations.reduce((total, reservation) => {
    const durationMs = Math.max(0, reservation.endsAt.getTime() - reservation.startsAt.getTime());
    return total + Math.round(hourlyRateCents * durationMs / 3_600_000);
  }, 0);
}

export function calculateClubFinancials(
  reservations: FinancialReservation[],
  defaultTrainerRateCents: number,
  defaultClientRateCents: number,
) {
  const completedMinutes = reservations.reduce(
    (total, reservation) => total + Math.max(0, reservation.endsAt.getTime() - reservation.startsAt.getTime()) / 60_000,
    0,
  );
  const cashReservations = reservations.filter((reservation) => reservation.paymentMethod === 'CASH');
  const creditReservations = reservations.filter((reservation) => reservation.paymentMethod === 'FREE_TRAINING');
  const cashTurnoverCents = cashReservations.reduce((total, reservation) => total + reservation.priceCents, 0);
  const creditMinutesUsed = reservations.reduce(
    (total, reservation) => total + reservation.participants.reduce(
      (participantTotal, participant) => participantTotal + (participant.creditUsed ? participant.creditMinutes : 0),
      0,
    ),
    0,
  );
  const creditValueCents = reservations.reduce(
    (total, reservation) => total + reservation.participants.reduce(
      (participantTotal, participant) => participantTotal + (
        participant.creditUsed
          ? Math.round((participant.clientHourlyRateCents ?? defaultClientRateCents) * participant.creditMinutes / 60)
          : 0
      ),
      0,
    ),
    0,
  );
  const trainerPayCents = reservations.reduce((total, reservation) => {
    if (!reservation.trainer) return total;
    const rate = reservation.trainer.trainerRateCents ?? defaultTrainerRateCents;
    return total + calculateTrainerPayCents([reservation], rate);
  }, 0);
  const trainerReservations = reservations.filter((reservation) => reservation.trainer !== null);
  const trainerPaidMinutes = trainerReservations.reduce(
    (total, reservation) => total + Math.max(0, reservation.endsAt.getTime() - reservation.startsAt.getTime()) / 60_000,
    0,
  );

  return {
    completedMinutes,
    cashTurnoverCents,
    creditValueCents,
    serviceTurnoverCents: cashTurnoverCents + creditValueCents,
    cashReservations: cashReservations.length,
    creditReservations: creditReservations.length,
    creditMinutesUsed,
    trainerReservations: trainerReservations.length,
    trainerPaidMinutes,
    trainerPayCents,
    profitAfterTrainerPayCents: cashTurnoverCents + creditValueCents - trainerPayCents,
  };
}