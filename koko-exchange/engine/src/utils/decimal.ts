// Simple decimal utility to avoid floating point precision issues
// This is a basic implementation - for production, consider using a library like decimal.js

export class Decimal {
    private value: number;
    private precision: number;

    constructor(value: string | number, precision: number = 8) {
        this.precision = precision;
        this.value = typeof value === 'string' ? parseFloat(value) : value;
    }

    add(other: Decimal | number): Decimal {
        const otherValue = other instanceof Decimal ? other.value : other;
        return new Decimal(this.value + otherValue, this.precision);
    }

    subtract(other: Decimal | number): Decimal {
        const otherValue = other instanceof Decimal ? other.value : other;
        return new Decimal(this.value - otherValue, this.precision);
    }

    multiply(other: Decimal | number): Decimal {
        const otherValue = other instanceof Decimal ? other.value : other;
        return new Decimal(this.value * otherValue, this.precision);
    }

    divide(other: Decimal | number): Decimal {
        const otherValue = other instanceof Decimal ? other.value : other;
        return new Decimal(this.value / otherValue, this.precision);
    }

    equals(other: Decimal | number): boolean {
        const otherValue = other instanceof Decimal ? other.value : other;
        return Math.abs(this.value - otherValue) < Number.EPSILON;
    }

    greaterThan(other: Decimal | number): boolean {
        const otherValue = other instanceof Decimal ? other.value : other;
        return this.value > otherValue;
    }

    lessThan(other: Decimal | number): boolean {
        const otherValue = other instanceof Decimal ? other.value : other;
        return this.value < otherValue;
    }

    greaterThanOrEqual(other: Decimal | number): boolean {
        const otherValue = other instanceof Decimal ? other.value : other;
        return this.value >= otherValue;
    }

    lessThanOrEqual(other: Decimal | number): boolean {
        const otherValue = other instanceof Decimal ? other.value : other;
        return this.value <= otherValue;
    }

    toString(): string {
        return this.value.toFixed(this.precision);
    }

    toNumber(): number {
        return this.value;
    }

    static fromString(value: string, precision: number = 8): Decimal {
        return new Decimal(value, precision);
    }

    static fromNumber(value: number, precision: number = 8): Decimal {
        return new Decimal(value, precision);
    }

    static zero(precision: number = 8): Decimal {
        return new Decimal(0, precision);
    }

    static one(precision: number = 8): Decimal {
        return new Decimal(1, precision);
    }
}

// Helper functions for common operations
export function add(a: string | number, b: string | number): string {
    return new Decimal(a).add(new Decimal(b)).toString();
}

export function subtract(a: string | number, b: string | number): string {
    return new Decimal(a).subtract(new Decimal(b)).toString();
}

export function multiply(a: string | number, b: string | number): string {
    return new Decimal(a).multiply(new Decimal(b)).toString();
}

export function divide(a: string | number, b: string | number): string {
    return new Decimal(a).divide(new Decimal(b)).toString();
}

export function compare(a: string | number, b: string | number): number {
    const decimalA = new Decimal(a);
    const decimalB = new Decimal(b);
    
    if (decimalA.equals(decimalB)) return 0;
    if (decimalA.greaterThan(decimalB)) return 1;
    return -1;
}

