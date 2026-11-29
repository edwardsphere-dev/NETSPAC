import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [membership, setMembership] = useState(null) // { role, school: {...} }
  const [loading, setLoading] = useState(true)

  // Loads the person's profile and school from the database
  const loadUserData = useCallback(async (userId) => {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    setProfile(profileData)

    const { data: membershipData, error } = await supabase
      .from('school_memberships')
      .select('role, status, schools(*)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle()

    if (error) console.error('Could not load school membership:', error.message)

    if (membershipData) {
      setMembership({ role: membershipData.role, school: membershipData.schools })
    } else {
      setMembership(null)
    }
  }, [])

  useEffect(() => {
    // This runs when the site opens, and again on every login and logout
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)

      // Quietly refreshed login tokens need no reload
      if (event === 'TOKEN_REFRESHED') return

      if (newSession) {
        setLoading(true)
        // setTimeout avoids a known Supabase lock-up when calling the
        // database from inside this listener
        setTimeout(async () => {
          await loadUserData(newSession.user.id)
          setLoading(false)
        }, 0)
      } else {
        setProfile(null)
        setMembership(null)
        setLoading(false)
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [loadUserData])

  // Reload the school details on demand (always checks the live login)
  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session) await loadUserData(data.session.user.id)
  }, [loadUserData])

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    membership,
    school: membership?.school ?? null,
    isOwner: membership?.role === 'owner',
    loading,
    refresh,
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}