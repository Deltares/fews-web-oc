import { configManager } from '../application-config/'
import { UserManager, User, UserManagerSettings } from 'oidc-client-ts'
import { RequestHeaderAuthorization } from '../application-config/ApplicationConfig'

export class AuthenticationManager {
  userManager!: UserManager
  /** The user is removed for a new sign-in, not because of a sign-out */
  isSessionExpired = false
  private user: User | null = null
  private userReady: Promise<void> | null = null
  private userLoaded: Promise<void> | null = null

  init(settings: UserManagerSettings): Promise<void> {
    this.userReady = this.initializeUser(settings)
    return this.userReady
  }

  private async initializeUser(settings: UserManagerSettings): Promise<void> {
    this.userManager = new UserManager(settings)
    this.userLoaded = new Promise<void>((resolve) => {
      this.userManager.events.addUserLoaded((user) => {
        this.user = user
        if (this.user) resolve()
      })
    })

    const storedUser = await this.userManager.getUser()
    this.user = this.user ?? storedUser
  }

  public async getUser(): Promise<User | null> {
    if (this.userReady == null) {
      // Authentication is disabled
      return null
    }
    await this.userReady
    if (!this.user) await this.userLoaded
    await this.checkExpired(this.user)
    return this.user
  }

  private async checkExpired(user: User | null): Promise<void> {
    if (!user) return
    if (!user.expired) return

    try {
      this.user = await this.userManager.signinSilent()
    } catch (error) {
      console.error('Silent sign-in failed:', error)
      // Redirect to interactive login as a fallback
      this.isSessionExpired = true
      await this.userManager.removeUser()
      const base = import.meta.env.BASE_URL
      const redirect =
        window.location.pathname.slice(base.length) +
        window.location.search +
        window.location.hash
      // Encoded twice, as the router does for its own redirect to the login:
      // the query takes off one, and the router the other after signing in
      const encoded = encodeURIComponent(encodeURIComponent(redirect))
      window.location.href = `${base}login?redirect=${encoded}`
      // The following return ensures no further code is executed after signinRedirect,
      // as it performs a full-page navigation and interrupts the current execution.
      return
    }
  }

  public async getAccessToken(): Promise<string> {
    if (!configManager.authenticationIsEnabled) return ''
    if (
      configManager.get('VITE_REQUEST_HEADER_AUTHORIZATION') !==
      RequestHeaderAuthorization.BEARER
    )
      return ''
    const user = await this.getUser()
    if (user !== null) {
      return user.access_token
    }
    throw new Error('User is undefined')
  }

  public async getAuthorizationHeaders(): Promise<Headers> {
    if (!configManager.authenticationIsEnabled) return new Headers({})
    if (
      configManager.get('VITE_REQUEST_HEADER_AUTHORIZATION') ===
      RequestHeaderAuthorization.BEARER
    ) {
      const token = await this.getAccessToken()
      const requestAuthHeaders = new Headers({
        Authorization: `Bearer ${token}`,
      })
      return requestAuthHeaders
    }
    return new Headers({})
  }
}

export const authenticationManager = new AuthenticationManager()
