import { CurrencyCode } from '../types/finance';
import { addMonths } from './dateUtils';

export interface LoanParams {
  name: string;
  totalPrice: number;
  downPayment: number;
  annualRatePct: number;
  termMonths: number;
  currency: CurrencyCode;
  paymentType: 'annuity' | 'differentiated';
  startDate: string;
  extraMonthlyPayment: number;
}

export interface LoanScheduleResult {
  principal: number;
  baseMonthlyPayment: number;
  lastMonthlyPayment: number;
  actualMonths: number;
  monthsSaved: number;
  totalInterest: number;
  baseTotalInterest: number;
  interestSaved: number;
  totalPaid: number;
  endDate: string;
}

function runAmortization(
  principal: number,
  annualRatePct: number,
  termMonths: number,
  paymentType: 'annuity' | 'differentiated',
  extraMonthlyPayment: number,
): {
  firstPayment: number;
  lastPayment: number;
  actualMonths: number;
  totalInterest: number;
} {
  if (principal <= 0 || termMonths <= 0) {
    return { firstPayment: 0, lastPayment: 0, actualMonths: 0, totalInterest: 0 };
  }

  const monthlyRate = annualRatePct > 0 ? annualRatePct / 100 / 12 : 0;

  let annuityBase = 0;
  if (paymentType === 'annuity') {
    if (monthlyRate === 0) {
      annuityBase = principal / termMonths;
    } else {
      const factor = Math.pow(1 + monthlyRate, termMonths);
      annuityBase = (principal * (monthlyRate * factor)) / (factor - 1);
    }
  }

  const basePrincipalPart = principal / termMonths;
  let remaining = principal;
  let totalInterest = 0;
  let firstPayment = 0;
  let lastPayment = 0;
  let actualMonths = 0;

  for (let m = 1; m <= termMonths && remaining > 0.01; m++) {
    const interest = remaining * monthlyRate;
    const scheduledPrincipal =
      paymentType === 'annuity'
        ? Math.max(0, annuityBase - interest)
        : basePrincipalPart;

    const desiredPrincipal = scheduledPrincipal + Math.max(0, extraMonthlyPayment);
    const actualPrincipal = Math.min(remaining, desiredPrincipal);
    const payment = actualPrincipal + interest;

    if (m === 1) firstPayment = payment;
    lastPayment = payment;
    totalInterest += interest;
    remaining -= actualPrincipal;
    actualMonths = m;
  }

  return {
    firstPayment,
    lastPayment,
    actualMonths,
    totalInterest,
  };
}

export function calculateLoanSchedule(params: LoanParams): LoanScheduleResult {
  const totalPrice = Math.max(0, params.totalPrice);
  const downPayment = Math.min(totalPrice, Math.max(0, params.downPayment));
  const principal = Math.max(0, totalPrice - downPayment);
  const termMonths = Math.max(1, Math.round(params.termMonths));
  const rate = Math.max(0, params.annualRatePct);
  const extra = Math.max(0, params.extraMonthlyPayment);

  const baseline = runAmortization(principal, rate, termMonths, params.paymentType, 0);
  const withExtra =
    extra > 0
      ? runAmortization(principal, rate, termMonths, params.paymentType, extra)
      : baseline;

  return {
    principal,
    baseMonthlyPayment: baseline.firstPayment,
    lastMonthlyPayment: withExtra.lastPayment,
    actualMonths: withExtra.actualMonths,
    monthsSaved: Math.max(0, baseline.actualMonths - withExtra.actualMonths),
    totalInterest: withExtra.totalInterest,
    baseTotalInterest: baseline.totalInterest,
    interestSaved: Math.max(0, baseline.totalInterest - withExtra.totalInterest),
    totalPaid: downPayment + principal + withExtra.totalInterest,
    endDate: addMonths(params.startDate, withExtra.actualMonths),
  };
}
