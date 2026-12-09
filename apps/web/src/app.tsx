import { Route, Routes } from 'react-router-dom'

import { CompanyScreen } from './screens/company-screen'
import { HomeScreen } from './screens/home-screen'
import { NotFoundScreen } from './screens/not-found-screen'
import { ScoresScreen } from './screens/scores-screen'
import { AppShell } from './shell/app-shell'
import { COMPANY_ROUTE, HOME_PATH, NOT_FOUND_ROUTE, SCORES_PATH } from './shell/navigation.constants'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path={HOME_PATH} element={<HomeScreen />} />
        <Route path={SCORES_PATH} element={<ScoresScreen />} />
        <Route path={COMPANY_ROUTE} element={<CompanyScreen />} />
        <Route path={NOT_FOUND_ROUTE} element={<NotFoundScreen />} />
      </Route>
    </Routes>
  )
}
