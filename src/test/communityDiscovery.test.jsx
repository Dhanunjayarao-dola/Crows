import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CommunityPage, JobsPage, SearchPage, CommunityAdminPage } from '../pages/community/CommunityPages';

const mocks=vi.hoisted(()=>({community:vi.fn(),search:vi.fn()}));
vi.mock('../lib/community/service',()=>({
  community:mocks.community,searchCommunity:mocks.search,SEARCH_CATEGORIES:[['community','Discussions'],['jobs','Recruitment']],
  uploadCommunityPdf:vi.fn(),removeUnlinkedPdf:vi.fn(),communityPdf:vi.fn(),reviewDocument:vi.fn(),
}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({user:{id:'test-user'}})}));
vi.mock('../lib/database',()=>({query:vi.fn(),rpc:vi.fn()}));
vi.mock('../lib/supabase',()=>({supabase:null}));
const mount=Component=>render(<MemoryRouter><Component/></MemoryRouter>);
beforeEach(()=>{vi.clearAllMocks();mocks.community.mockResolvedValue([]);mocks.search.mockResolvedValue([]);});
describe('Phase 8 discovery',()=>{
  it('shows anonymous discussions without an identity',async()=>{
    mocks.community.mockResolvedValue([{id:'thread-1',title:'Study question',author:'Anonymous aspirant',
      exam:'ssc-cgl',subject:'math',topic:'Algebra',replies:0}]);
    mount(CommunityPage);
    expect(await screen.findByText('Study question')).toBeInTheDocument();
    expect(screen.getByText(/Anonymous aspirant/)).toBeInTheDocument();
  });
  it('labels unverified submissions and does not offer calendar tracking for them',async()=>{
    mocks.community.mockResolvedValue([{id:'job-1',title:'Submitted notice',organization:'Test organization',
      notice:'TEST',status:'submitted',category:'other'}]);
    mount(JobsPage);
    expect(await screen.findByText(/Community submission · unverified/)).toBeInTheDocument();
    expect(screen.queryByText('Add deadline to calendar')).not.toBeInTheDocument();
  });
  it('passes category and exam filters to server search',async()=>{
    mocks.search.mockResolvedValue([{id:'1',category:'community',title:'Algebra discussion',path:'/qa?thread=1'}]);
    render(<MemoryRouter initialEntries={['/search?q=algebra']}><SearchPage/></MemoryRouter>);
    expect(await screen.findByText('Algebra discussion')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Discussions'}));
    await waitFor(()=>expect(mocks.search).toHaveBeenLastCalledWith('algebra',{category:'community'}));
  });
  it('shows access errors for unprovisioned staff',async()=>{
    mocks.community.mockRejectedValue(Error('Access denied'));
    mount(CommunityAdminPage);
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(screen.queryByText('Recruitment verification')).not.toBeInTheDocument();
  });
});
