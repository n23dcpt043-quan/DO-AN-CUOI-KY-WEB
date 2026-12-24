/**
 * Sinh ma ghe cho mot xe: hang A, B, C... moi hang `seatsPerRow` ghe.
 * Vi du seatCount=10, seatsPerRow=4 -> A1 A2 A3 A4 B1 B2 B3 B4 C1 C2.
 * Dung chung cho seed va (sau nay) khi tao chuyen moi.
 */
export function generateSeatNumbers(seatCount: number, seatsPerRow: number): string[] {
  if (!Number.isInteger(seatCount) || seatCount <= 0) throw new Error("seatCount must be a positive integer");
  if (!Number.isInteger(seatsPerRow) || seatsPerRow <= 0) throw new Error("seatsPerRow must be a positive integer");
  const rows = Math.ceil(seatCount / seatsPerRow);
  if (rows > 26) throw new Error("Too many rows (max 26)");
  const seats: string[] = [];
  for (let i = 0; i < seatCount; i++) {
    const row = String.fromCharCode(65 + Math.floor(i / seatsPerRow));
    seats.push(`${row}${(i % seatsPerRow) + 1}`);
  }
  return seats;
}
