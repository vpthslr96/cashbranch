import { describe, expect, it } from 'vitest';
import { calculateLoanSchedule } from '../loanMath';

describe('loanMath', () => {
  it('handles 0% installment cleanly with zero interest', () => {
    const res = calculateLoanSchedule({
      name: 'Рассрочка',
      totalPrice: 4800,
      downPayment: 0,
      annualRatePct: 0,
      termMonths: 12,
      currency: 'BYN',
      paymentType: 'annuity',
      startDate: '2026-01-15',
      extraMonthlyPayment: 0,
    });

    expect(res.principal).toBe(4800);
    expect(res.baseMonthlyPayment).toBeCloseTo(400, 2);
    expect(res.totalInterest).toBe(0);
    expect(res.actualMonths).toBe(12);
    expect(res.endDate).toBe('2027-01-15');
  });

  it('computes annuity monthly payment and total interest accurately', () => {
    const res = calculateLoanSchedule({
      name: 'Автокредит',
      totalPrice: 20000,
      downPayment: 5000,
      annualRatePct: 12,
      termMonths: 24,
      currency: 'BYN',
      paymentType: 'annuity',
      startDate: '2026-01-01',
      extraMonthlyPayment: 0,
    });

    expect(res.principal).toBe(15000);
    // Standard 12% APR / 24m on 15,000 => ~706.10/mo
    expect(res.baseMonthlyPayment).toBeCloseTo(706.1, 1);
    expect(res.totalInterest).toBeGreaterThan(1900);
    expect(res.totalInterest).toBeLessThan(2000);
    expect(res.actualMonths).toBe(24);
  });

  it('computes differentiated payments decreasing from first to last month', () => {
    const res = calculateLoanSchedule({
      name: 'Дифф',
      totalPrice: 12000,
      downPayment: 0,
      annualRatePct: 12,
      termMonths: 12,
      currency: 'BYN',
      paymentType: 'differentiated',
      startDate: '2026-01-01',
      extraMonthlyPayment: 0,
    });

    expect(res.baseMonthlyPayment).toBeCloseTo(1120, 2); // 1000 principal + 120 interest
    expect(res.lastMonthlyPayment).toBeCloseTo(1010, 2); // 1000 principal + 10 interest
    expect(res.baseMonthlyPayment).toBeGreaterThan(res.lastMonthlyPayment);
  });

  it('reduces actualMonths and totalInterest when extraMonthlyPayment > 0', () => {
    const res = calculateLoanSchedule({
      name: 'Ипотека',
      totalPrice: 100000,
      downPayment: 20000,
      annualRatePct: 14,
      termMonths: 120,
      currency: 'BYN',
      paymentType: 'annuity',
      startDate: '2026-01-01',
      extraMonthlyPayment: 400,
    });

    expect(res.actualMonths).toBeLessThan(120);
    expect(res.monthsSaved).toBe(120 - res.actualMonths);
    expect(res.interestSaved).toBeGreaterThan(0);
    expect(res.totalInterest).toBeLessThan(res.baseTotalInterest);
  });
});
