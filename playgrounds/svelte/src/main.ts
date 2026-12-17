import { mount } from 'svelte'

import App from './App.svelte'
import './playground.css'

mount(App, { target: document.getElementById('app')! })
