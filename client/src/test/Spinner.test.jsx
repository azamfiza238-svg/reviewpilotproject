import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import Spinner from '../components/Spinner';

describe('Spinner component', () => {
  it('renders spinner wrapper and spinner element', () => {
    const { container } = render(<Spinner />);
    expect(container.querySelector('.spinner-wrap')).toBeInTheDocument();
    expect(container.querySelector('.spinner')).toBeInTheDocument();
  });
});
