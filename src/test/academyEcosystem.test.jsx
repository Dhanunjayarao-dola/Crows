import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CourseDiscovery, AcademyDay } from '../pages/academies/AcademyEcosystem';
import { academy } from '../lib/academy/service';

vi.mock('../lib/academy/service',()=>({academy:{catalog:vi.fn(),calendar:vi.fn(),enrol:vi.fn()}}));
const courses=[
 {id:'1',title:'Networks',verified:true,status:'published',exams:['gate'],subjects:['network-theory'],
  language:'en',durationDays:30,priceInr:0,batches:[],modules:[]},
 {id:'2',title:'Hidden',verified:false,status:'published',exams:[],subjects:[],language:'en',batches:[]},
 {id:'3',title:'Revision',verified:true,status:'published',exams:[],subjects:[],language:'hi',
  durationDays:10,priceInr:100,batches:[],modules:[]}
];
const show=component=>render(<MemoryRouter>{component}</MemoryRouter>);
beforeEach(()=>{vi.clearAllMocks();academy.catalog.mockResolvedValue(courses);});
describe('Academy discovery',()=>{
 it('shows only verified published courses and filters by price',async()=>{
  const user=userEvent.setup();show(<CourseDiscovery/>);
  expect(await screen.findByRole('heading',{name:'Networks'})).toBeVisible();
  expect(screen.queryByText('Hidden')).toBeNull();
  await user.selectOptions(screen.getByLabelText('Price'),'free');
  expect(screen.queryByRole('heading',{name:'Revision'})).toBeNull();
  expect(academy.enrol).not.toHaveBeenCalled();
 });
 it('links scheduled classes from the selected calendar day',async()=>{
  academy.calendar.mockResolvedValue([{id:'room',title:'Class',startsAt:'2026-12-20T08:00:00Z'}]);
  show(<AcademyDay day="2026-12-20"/>);
  const link=await screen.findByRole('link',{name:'Class'});
  expect(link).toHaveAttribute('href','/classrooms/room');
  expect(academy.calendar).toHaveBeenCalledWith('2026-12-20');
 });
});
