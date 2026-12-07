import { Route, Routes } from 'react-router-dom'

import { AdminScreen } from './screens/admin-screen'
import { NotFoundScreen } from './screens/not-found-screen'
import { AppShell } from './shell/app-shell'
import { HOME_PATH, NOT_FOUND_ROUTE } from './shell/navigation.constants'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path={HOME_PATH} element={<AdminScreen />} />
        <Route path={NOT_FOUND_ROUTE} element={<NotFoundScreen />} />
      </Route>
    </Routes>
  )
}
