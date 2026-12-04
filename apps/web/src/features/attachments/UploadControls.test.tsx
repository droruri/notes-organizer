import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { UploadControls } from './UploadControls';

afterEach(cleanup);

describe('UploadControls', () => {
  it('forwards picks from both hidden inputs to onPick', () => {
    const onPick = vi.fn();
    render(<UploadControls onPick={onPick} />);
    fireEvent.change(screen.getByTestId('attachment-input'), { target: { files: [] } });
    fireEvent.change(screen.getByTestId('attachment-camera-input'), { target: { files: [] } });
    expect(onPick).toHaveBeenCalledTimes(2);
  });

  it('opens the matching hidden input from each button', () => {
    render(<UploadControls onPick={vi.fn()} />);
    const file = screen.getByTestId<HTMLInputElement>('attachment-input');
    const camera = screen.getByTestId<HTMLInputElement>('attachment-camera-input');
    const clickFile = vi.spyOn(file, 'click');
    const clickCamera = vi.spyOn(camera, 'click');
    const [add, takePhoto] = screen.getAllByRole('button');
    if (!add || !takePhoto) throw new Error('missing button');
    fireEvent.click(add);
    fireEvent.click(takePhoto);
    expect(clickFile).toHaveBeenCalledOnce();
    expect(clickCamera).toHaveBeenCalledOnce();
  });
});
