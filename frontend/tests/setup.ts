// Vitest setup: unmount what each test rendered (Testing Library cleans up by itself only with globals on).
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => { cleanup(); });
