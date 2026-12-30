import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { remainingSeconds, formatClock, assessments } from '../lib/learning/service';
import { AttemptPage } from '../pages/learning/AssessmentPages';

vi.mock('../lib/learning/service', async original => ({
  ...await original(),
  assessments: { attempt:vi.fn() },
}));
const initial={id:'attempt-1',serverNow:'2026-01-01T10:00:00Z',expiresAt:'2026-01-01T10:10:00Z',
  questions:[{id:'q1',position:1,kind:'single',prompt:'Which option?',options:['A','B'],response:null,review:false}]};
describe('assessment client boundary',()=>{
  it('uses server time and elapsed monotonic time for the display',()=>{
    expect(remainingSeconds(initial.expiresAt,initial.serverNow,1500)).toBe(599);
    expect(remainingSeconds(initial.expiresAt,initial.serverNow,700000)).toBe(0);
    expect(formatClock(65)).toBe('01:05');
  });
  it('sends answers without scores and reveals results only after submission',async()=>{
    const user=userEvent.setup();
    assessments.attempt.mockImplementation(async(_id,action)=>{
      if(action==='submit')return {...initial,submittedAt:initial.serverNow,
        result:{score:1,correct:1,incorrect:0,unanswered:0,accuracy:100,seconds:2,details:[]}};
      return initial;
    });
    render(<MemoryRouter initialEntries={['/attempts/attempt-1']}><Routes>
      <Route path="/attempts/:id" element={<AttemptPage/>}/></Routes></MemoryRouter>);
    expect(await screen.findByText('Which option?')).toBeInTheDocument();
    expect(screen.queryByText('Assessment result')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio',{name:'B'}));
    await waitFor(()=>expect(assessments.attempt).toHaveBeenCalledWith('attempt-1','answer',
      {questionId:'q1',response:[1],review:false}));
    await user.click(screen.getByRole('button',{name:'Submit assessment'}));
    expect(await screen.findByText('Assessment result')).toBeInTheDocument();
  });
});
