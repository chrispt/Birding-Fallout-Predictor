// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import FeedbackModal from '../src/components/common/FeedbackModal'
import TripCalendarGrid from '../src/components/planner/TripCalendarGrid'
import HotspotsPage from '../src/pages/HotspotsPage'
import HomePage from '../src/pages/HomePage'

vi.mock('../src/components/map/FalloutMap', () => ({ default: () => null }))
vi.mock('../src/components/hotspots/SuggestedSitesPanel', () => ({ default: () => null }))

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ hourly: {} }) })))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('feedback form', () => {
  it('has no email field and puts no email in the issue', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { container } = render(<FeedbackModal isOpen onClose={() => {}} />)
    expect(container.querySelector('input[type="email"]')).toBeNull()
    fireEvent.submit(container.querySelector('form'))
    expect(new URL(open.mock.calls[0][0]).searchParams.get('body')).not.toMatch(/email/i)
  })
})

describe('trip planner grid', () => {
  it('shows a missing forecast as no data, not 0', () => {
    const data = {
      dates: ['2026-05-01'],
      hotspots: [{ name: 'A', state: 'TX', predictions: [] }],
      bestOverall: null,
      bestByDate: {},
      bestByHotspot: {}
    }
    render(<TripCalendarGrid data={data} onCellClick={() => {}} />)
    expect(screen.getByTitle('No forecast for this date').textContent.trim()).toBe('--')
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('hotspots page', () => {
  const renderPage = () => render(<MemoryRouter><HotspotsPage /></MemoryRouter>)

  it('unlocks eBird search as soon as a first key is saved', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'eBird Search' }))
    expect(screen.getByText('eBird API Key Required')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('eBird API Key'), { target: { value: 'test-key' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByLabelText('Search eBird hotspots by state')).toBeTruthy())
  })

  it('shows each field error when Add Location is submitted empty', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /My Locations/ }))
    fireEvent.click(screen.getByRole('button', { name: '+ Add Custom Location' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Location' }))
    for (const text of ['Name is required', 'Latitude is required', 'Longitude is required']) {
      expect(screen.getByText(text)).toBeTruthy()
    }
  })
})

describe('home page hand-off', () => {
  it('keeps the name and zero coordinate, then clears router state', async () => {
    let routerState
    function Probe() {
      routerState = useLocation().state
      return null
    }
    render(
      <MemoryRouter initialEntries={[{ pathname: '/', state: { lat: 0, lon: -80, name: 'Equator Point' } }]}>
        <HomePage />
        <Probe />
      </MemoryRouter>
    )
    await waitFor(() => expect(routerState).toBeNull())
    expect(screen.getByText('Equator Point')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('bfp_selected_location'))).toEqual({ lat: 0, lon: -80, name: 'Equator Point' })
  })
})
